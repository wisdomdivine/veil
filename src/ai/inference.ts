import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  type Content,
  type Part,
} from 'firebase/ai';
import {
  DEFAULT_DLP_POLICY,
  getFirebaseRuntime,
  matchesStrictLocalDomain,
  type DlpPolicyConfig,
} from '../firebase';
import { redactDocument, type RedactionResult } from '../redact';
import type { AnalysisPreset } from '../samples';
import { parseAnalysisMarkdown, type FindingItem, type ParsedAnalysis } from './parser';
import {
  buildSystemInstruction,
  buildUserPrompt,
  REPORT_PAGE_FLAG_DECLARATION,
} from './prompt';
import { runLocalSemanticScrub } from './semanticScrub';

export type LocalModelStatus = 'ready' | 'downloadable' | 'downloading' | 'unavailable';

export type RoutingPreference = 'auto' | 'local-only' | 'force-cloud' | 'force-on-device';

export interface WorkTraceStep {
  id: string;
  actor: 'local' | 'vault' | 'cloud';
  label: string;
  detail?: string;
}

export interface AnalyzeOptions {
  preset: AnalysisPreset;
  routing: RoutingPreference;
  extraTerms?: string[];
  pageUrl?: string | null;
  policy?: DlpPolicyConfig;
  useSemanticScrub?: boolean;
  deepHighlightMode?: boolean;
  onStreamText?: (partialMarkdown: string, sourceHint: 'on-device' | 'cloud') => void;
}

export interface AnalyzeResult {
  markdown: string;
  parsed: ParsedAnalysis;
  source: 'on-device' | 'cloud';
  durationMs: number;
  payloadSent: string | null;
  redaction: RedactionResult;
  routeReason: string;
  traceSteps: WorkTraceStep[];
  toolCallsCount: number;
  estimatedCloudTokensSaved: number;
  usedDirectLocalFallback: boolean;
}

export async function checkLocalModelAvailability(): Promise<LocalModelStatus> {
  if (typeof globalThis.LanguageModel === 'undefined') {
    return 'unavailable';
  }
  try {
    const status = await globalThis.LanguageModel.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    if (status === 'available' || status === 'readily') return 'ready';
    if (status === 'downloadable' || status === 'after-download') return 'downloadable';
    if (status === 'downloading') return 'downloading';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * Triggers Chrome's on-device Gemini Nano download using Firebase AI Logic's
 * `initializeDeviceModel`. Must be invoked from a direct user gesture (click).
 */
export async function warmUpLocalModel(
  onProgress?: (progress: number) => void
): Promise<LocalModelStatus> {
  const runtime = getFirebaseRuntime();
  if (runtime) {
    try {
      const model = getGenerativeModel(runtime.ai, {
        mode: InferenceMode.ONLY_ON_DEVICE,
        onDeviceParams: {
          createOptions: {
            expectedInputs: [{ type: 'text', languages: ['en'] }],
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
          },
        },
      });
      await model.initializeDeviceModel((p) => onProgress?.(p));
      return await checkLocalModelAvailability();
    } catch {
      // Fallback to direct LanguageModel.create below
    }
  }

  if (typeof globalThis.LanguageModel !== 'undefined') {
    const session = await globalThis.LanguageModel.create({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      monitor(m) {
        m.addEventListener('downloadprogress', (event) => {
          const evt = event as Event & { loaded?: number; total?: number };
          if (typeof evt.loaded === 'number') {
            const ratio = evt.total && evt.total > 0 ? evt.loaded / evt.total : evt.loaded;
            onProgress?.(Math.min(1, Math.max(0, ratio)));
          }
        });
      },
    });
    session.destroy?.();
  }

  return await checkLocalModelAvailability();
}

async function runDirectLocalLanguageModel(
  systemInstruction: string,
  userPrompt: string,
  onChunk?: (partial: string) => void
): Promise<string> {
  if (typeof globalThis.LanguageModel === 'undefined') {
    throw new Error('This Chrome browser does not support the built in local model.');
  }
  const session = await globalThis.LanguageModel.create({
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
    initialPrompts: [{ role: 'system', content: systemInstruction }],
  });

  try {
    if (session.promptStreaming) {
      let accumulated = '';
      for await (const chunk of session.promptStreaming(userPrompt)) {
        accumulated += chunk;
        onChunk?.(accumulated);
      }
      if (accumulated.trim()) return accumulated;
    }
    return await session.prompt(userPrompt);
  } finally {
    session.destroy?.();
  }
}

export async function analyzeDocument(
  rawText: string,
  options: AnalyzeOptions
): Promise<AnalyzeResult> {
  const startedAt = performance.now();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Add some text or pick a sample before running Veil.');
  }

  const policy = options.policy ?? DEFAULT_DLP_POLICY;
  const combinedTerms = [...policy.orgRedactionTerms, ...(options.extraTerms ?? [])];
  const traceSteps: WorkTraceStep[] = [];

  // Step 1: Deterministic local privacy scan
  const firstPass = redactDocument(trimmed, { extraTerms: combinedTerms });

  // Evaluate routing early so we only run an extra Nano semantic scan when data may go to cloud
  const matchedDomainRule = matchesStrictLocalDomain(
    options.pageUrl,
    policy.strictLocalDomains
  );
  const preLimitExceeded = firstPass.result.redactedText.length > policy.localCharLimit;
  const likelyCloud =
    !matchedDomainRule &&
    options.routing !== 'local-only' &&
    policy.cloudEnabled &&
    options.routing !== 'force-on-device' &&
    (options.routing === 'force-cloud' || preLimitExceeded || Boolean(options.deepHighlightMode));

  // Step 2: Optional local Nano semantic scrub before anything crosses the wire to cloud
  const semantic = await runLocalSemanticScrub(
    firstPass.result.redactedText,
    options.useSemanticScrub !== false && likelyCloud
  );

  const finalPass =
    semantic.entities.length > 0
      ? redactDocument(trimmed, {
          extraTerms: combinedTerms,
          semanticEntities: semantic.entities,
        })
      : firstPass;

  const { result: redaction, rehydrate } = finalPass;
  const redactedText = redaction.redactedText;

  traceSteps.push({
    id: 'vault-scan',
    actor: 'vault',
    label:
      redaction.stats.uniqueEntities > 0
        ? `Hid ${redaction.stats.uniqueEntities} private details locally`
        : 'Checked text locally for private details',
    detail:
      redaction.stats.uniqueEntities > 0
        ? `${redaction.stats.totalMatches} total matches replaced with safe tags`
        : 'No personal names, keys, or IDs found',
  });

  if (semantic.usedLocalAi) {
    traceSteps.push({
      id: 'local-semantic',
      actor: 'local',
      label:
        semantic.entities.length > 0
          ? `Local bot caught ${semantic.entities.length} extra sensitive terms`
          : 'Local bot checked context for hidden secrets',
      detail: `Checked on your machine in ${semantic.durationMs} ms`,
    });
  }

  // Step 3: Policy and routing evaluation
  const exceedsLocalLimit = redactedText.length > policy.localCharLimit;
  const cloudBlockedByPolicy =
    options.routing === 'local-only' ||
    Boolean(matchedDomainRule) ||
    !policy.cloudEnabled;

  let chosenMode: InferenceMode = InferenceMode.PREFER_ON_DEVICE;
  let routeReason = 'Short text runs on your device first';
  let useCloudTools = false;

  if (matchedDomainRule) {
    chosenMode = InferenceMode.ONLY_ON_DEVICE;
    routeReason = `Locked to your device by team rule for ${matchedDomainRule}`;
  } else if (options.routing === 'local-only') {
    chosenMode = InferenceMode.ONLY_ON_DEVICE;
    routeReason = 'Stay on device only mode is switched on';
  } else if (!policy.cloudEnabled) {
    chosenMode = InferenceMode.ONLY_ON_DEVICE;
    routeReason = 'Cloud access is turned off in team rules';
  } else if (options.routing === 'force-on-device') {
    chosenMode = InferenceMode.ONLY_ON_DEVICE;
    routeReason = 'Force on device mode is switched on';
  } else if (options.routing === 'force-cloud') {
    chosenMode = InferenceMode.ONLY_IN_CLOUD;
    useCloudTools = true;
    routeReason = 'Force cloud mode is switched on with safe text';
  } else if (exceedsLocalLimit) {
    chosenMode = InferenceMode.ONLY_IN_CLOUD;
    useCloudTools = true;
    routeReason = `Text is ${redactedText.length.toLocaleString()} chars, over the ${policy.localCharLimit.toLocaleString()} char local limit`;
  } else if (options.deepHighlightMode) {
    chosenMode = InferenceMode.ONLY_IN_CLOUD;
    useCloudTools = true;
    routeReason = 'Deep page scan uses cloud tools on masked text';
  }

  if (cloudBlockedByPolicy && exceedsLocalLimit) {
    const blockWhy = matchedDomainRule
      ? `this site matches your team local only rule (${matchedDomainRule})`
      : !policy.cloudEnabled
        ? 'cloud help is disabled in team rules'
        : 'Stay on device only is switched on';
    throw new Error(
      `This text is ${redactedText.length.toLocaleString()} characters, which is too long for the local model (${policy.localCharLimit.toLocaleString()} max), and ${blockWhy}. Shorten the selection or allow cloud help in Settings.`
    );
  }

  const systemInstruction = buildSystemInstruction(options.preset);
  const userPrompt = buildUserPrompt(redactedText, options.preset);
  const runtime = getFirebaseRuntime();

  let rawModelMarkdown = '';
  let resolvedSource: 'on-device' | 'cloud' = 'on-device';
  let toolFindings: FindingItem[] = [];
  let toolCallsCount = 0;
  let usedDirectLocalFallback = false;

  if (!runtime) {
    if (chosenMode === InferenceMode.ONLY_IN_CLOUD) {
      throw new Error(
        'Cloud fallback needs your Firebase project keys in .env.local. Follow SETUP.md or switch on Stay on device only for short docs.'
      );
    }
    const localState = await checkLocalModelAvailability();
    if (localState !== 'ready') {
      throw new Error(
        `Local model status is "${localState}" and Firebase config is missing. Check SETUP.md to enable Gemini Nano or add .env.local.`
      );
    }
    usedDirectLocalFallback = true;
    rawModelMarkdown = await runDirectLocalLanguageModel(
      systemInstruction,
      userPrompt,
      (partial) => options.onStreamText?.(rehydrate(partial), 'on-device')
    );
    resolvedSource = 'on-device';
  } else if (chosenMode === InferenceMode.ONLY_IN_CLOUD && useCloudTools) {
    // Cloud reasoning + Function Calling over strictly redacted payload
    const cloudModel = getGenerativeModel(runtime.ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: {
        model: policy.cloudModel,
        systemInstruction: `${systemInstruction}\nYou may call report_page_flag up to 4 times for the highest risk clauses or exposed secrets using exact verbatim quotes from the masked text, then write the full four heading markdown report.`,
        tools: [{ functionDeclarations: [REPORT_PAGE_FLAG_DECLARATION] }],
      },
    });

    const firstPrompt = `${userPrompt}\n\nCall report_page_flag for key risks you spot, and provide the full markdown summary under the four headings.`;
    const generateWithTransientRetry = async (req: string | { contents: Content[] }) => {
      try {
        return await cloudModel.generateContent(req);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Failed to fetch') || msg.includes('AI/error')) {
          return await cloudModel.generateContent(req);
        }
        throw err;
      }
    };

    const firstResult = await generateWithTransientRetry(firstPrompt);
    resolvedSource =
      firstResult.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on-device' : 'cloud';

    const calls = firstResult.response.functionCalls?.() ?? [];
    if (calls.length > 0) {
      toolCallsCount = calls.length;
      toolFindings = calls.map((call, idx) => {
        const args = (call.args ?? {}) as Record<string, unknown>;
        const sevRaw = String(args.severity ?? 'medium').toLowerCase();
        const severity: FindingItem['severity'] =
          sevRaw === 'high' || sevRaw === 'low' ? sevRaw : 'medium';
        return {
          id: `cloud-tool-${idx}`,
          severity,
          title: String(args.title ?? 'Flagged item'),
          quote: String(args.exactQuote ?? ''),
          reason: String(args.reason ?? ''),
        };
      });
    }

    const firstText = (() => {
      try {
        return firstResult.response.text();
      } catch {
        return '';
      }
    })();

    if (firstText.trim().length > 80) {
      rawModelMarkdown = firstText;
    } else if (calls.length > 0) {
      // Complete the function-calling turn so Gemini outputs the four-heading markdown report
      const modelContent = firstResult.response.candidates?.[0]?.content;
      const responseParts: Part[] = calls.map((call) => ({
        functionResponse: {
          name: call.name,
          response: { recorded: true },
        },
      }));
      const followUpContents: Content[] = [
        { role: 'user', parts: [{ text: firstPrompt }] },
        ...(modelContent ? [modelContent] : []),
        { role: 'user', parts: responseParts },
      ];
      const followUp = await generateWithTransientRetry({ contents: followUpContents });
      resolvedSource =
        followUp.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on-device' : 'cloud';
      rawModelMarkdown = followUp.response.text();
    } else {
      rawModelMarkdown = firstText;
    }
  } else {
    // Hybrid call via Firebase AI Logic (PREFER_ON_DEVICE or ONLY_ON_DEVICE)
    const hybridModel = getGenerativeModel(runtime.ai, {
      mode: chosenMode,
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
          initialPrompts: [
            { role: 'system', content: [{ type: 'text', value: systemInstruction }] },
          ],
        },
      },
      inCloudParams: {
        model: policy.cloudModel,
        systemInstruction,
      },
    });

    try {
      const streamRes = await hybridModel.generateContentStream(userPrompt);
      let streamedText = '';
      for await (const chunk of streamRes.stream) {
        const chunkText = chunk.text();
        if (chunkText) {
          streamedText += chunkText;
          const hint =
            chunk.inferenceSource === InferenceSource.IN_CLOUD ? 'cloud' : 'on-device';
          options.onStreamText?.(rehydrate(streamedText), hint);
        }
      }
      const finalResponse = await streamRes.response;
      resolvedSource =
        finalResponse.inferenceSource === InferenceSource.ON_DEVICE ? 'on-device' : 'cloud';
      rawModelMarkdown = finalResponse.text() || streamedText;
    } catch (streamErr) {
      if (chosenMode === InferenceMode.ONLY_ON_DEVICE) {
        throw streamErr;
      }
      const singleRes = await hybridModel.generateContent(userPrompt);
      resolvedSource =
        singleRes.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on-device' : 'cloud';
      rawModelMarkdown = singleRes.response.text();
    }
  }

  const durationMs = Math.round(performance.now() - startedAt);
  const rehydratedMarkdown = rehydrate(rawModelMarkdown);
  const rehydratedToolFindings = toolFindings.map((item) => ({
    ...item,
    title: rehydrate(item.title),
    quote: rehydrate(item.quote),
    reason: rehydrate(item.reason),
  }));

  const parsed = parseAnalysisMarkdown(rehydratedMarkdown, rehydratedToolFindings);

  if (resolvedSource === 'on-device') {
    traceSteps.push({
      id: 'local-inference',
      actor: 'local',
      label: 'Local bot read and explained everything on your machine',
      detail: 'Nothing left your browser',
    });
  } else {
    traceSteps.push({
      id: 'cloud-inference',
      actor: 'cloud',
      label:
        toolCallsCount > 0
          ? `Cloud bot reviewed safe text and flagged ${toolCallsCount} page spots`
          : 'Cloud bot reviewed the safe masked text',
      detail: `Model ${policy.cloudModel}`,
    });
    if (redaction.stats.uniqueEntities > 0) {
      traceSteps.push({
        id: 'vault-restore',
        actor: 'vault',
        label: 'Restored real names and details in your private view',
      });
    }
  }

  const estimatedCloudTokensSaved =
    resolvedSource === 'on-device' ? Math.max(120, Math.round(redactedText.length / 4) + 250) : 0;

  return {
    markdown: rehydratedMarkdown,
    parsed,
    source: resolvedSource,
    durationMs,
    payloadSent: resolvedSource === 'cloud' ? redactedText : null,
    redaction,
    routeReason,
    traceSteps,
    toolCallsCount,
    estimatedCloudTokensSaved,
    usedDirectLocalFallback,
  };
}
