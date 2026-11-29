import type { EntityCategory } from '../redact';

export interface SemanticScrubResult {
  entities: Array<{ value: string; category: EntityCategory }>;
  usedLocalAi: boolean;
  durationMs: number;
}

const GENERIC_SKIP = new Set([
  'summary',
  'none',
  'null',
  'n/a',
  'tenant',
  'landlord',
  'patient',
  'client',
  'contractor',
  'agreement',
  'document',
  'contract',
  'invoice',
  'error',
  'warning',
  'server',
]);

/**
 * Runs a fast, strictly local Gemini Nano pass (never hits network) to catch
 * context-dependent confidential phrases (project codenames, spoken passwords,
 * internal team names) that deterministic patterns can miss.
 */
export async function runLocalSemanticScrub(
  preRedactedText: string,
  enabled: boolean
): Promise<SemanticScrubResult> {
  const start = performance.now();
  if (!enabled || typeof globalThis.LanguageModel === 'undefined') {
    return { entities: [], usedLocalAi: false, durationMs: 0 };
  }

  let session: { prompt: (s: string, opts?: { signal?: AbortSignal }) => Promise<string>; destroy?: () => void } | null =
    null;

  try {
    const availability = await globalThis.LanguageModel.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    if (availability !== 'available' && availability !== 'readily') {
      return { entities: [], usedLocalAi: false, durationMs: 0 };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    try {
      session = await globalThis.LanguageModel.create({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        initialPrompts: [
          {
            role: 'system',
            content:
              'List only exact confidential entity strings still visible in the text such as secret project names, internal company names, or spoken passwords. Skip placeholders in square brackets. Output one exact string per line, or NONE if nothing extra is confidential.',
          },
        ],
      });

      const sample = preRedactedText.slice(0, 3200);
      const raw = await session.prompt(sample, { signal: controller.signal });
      const lines = raw
        .split('\n')
        .map((line) => line.replace(/^[-*\d.)\s]+/, '').replace(/^["']|["']$/g, '').trim())
        .filter((candidate) => {
          if (candidate.length < 4 || candidate.length > 64) return false;
          if (/^none$/i.test(candidate)) return false;
          if (/^\[.+\]$/.test(candidate)) return false;
          if (GENERIC_SKIP.has(candidate.toLowerCase())) return false;
          // Must actually appear verbatim in the text so we never invent redactions
          return preRedactedText.includes(candidate);
        });

      const unique = Array.from(new Set(lines)).slice(0, 8);
      return {
        entities: unique.map((value) => ({ value, category: 'ORG_TERM' as const })),
        usedLocalAi: true,
        durationMs: Math.round(performance.now() - start),
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {
      entities: [],
      usedLocalAi: false,
      durationMs: Math.round(performance.now() - start),
    };
  } finally {
    try {
      session?.destroy?.();
    } catch {
      // Ignore session cleanup errors
    }
  }
}
