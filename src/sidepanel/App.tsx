import { useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  Bug01Icon,
  CodeIcon,
  CursorMagicSelection02Icon,
  File02Icon,
  FileSearchIcon,
  Globe02Icon,
  LaptopIcon,
  SecurityCheckIcon,
  Settings02Icon,
  Shield01Icon,
  Upload01Icon,
} from '@hugeicons/core-free-icons';
import {
  analyzeDocument,
  checkLocalModelAvailability,
  warmUpLocalModel,
  type AnalyzeResult,
  type LocalModelStatus,
  type RoutingPreference,
} from '../ai/inference';
import {
  getActiveTabInfo,
  readActiveTabText,
  type ActiveTabInfo,
} from '../chrome/pageBridge';
import {
  DEFAULT_DLP_POLICY,
  getFirebaseEnvStatus,
  getFirebaseRuntime,
  loadDlpPolicy,
  matchesStrictLocalDomain,
  type DlpPolicyConfig,
} from '../firebase';
import { SAMPLE_DOCUMENTS, type AnalysisPreset, type SampleDocument } from '../samples';
import { AgentBridgeTab } from './components/AgentBridgeTab';
import { BotCursorTag, CloudBot, LocalBot, VaultBot } from './components/PersonalityBots';
import { ResultView } from './components/ResultView';
import { SettingsDrawer } from './components/SettingsDrawer';

type SourceTab = 'page' | 'selection' | 'paste' | 'bridge';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [preset, setPreset] = useState<AnalysisPreset>('contract');
  const [sourceTab, setSourceTab] = useState<SourceTab>('page');
  const [routing, setRouting] = useState<RoutingPreference>('auto');
  const [useSemanticScrub, setUseSemanticScrub] = useState(true);
  const [extraTermsText, setExtraTermsText] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [selectedSampleId, setSelectedSampleId] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTabInfo | null>(null);
  const [localModelStatus, setLocalModelStatus] = useState<LocalModelStatus>('unavailable');
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);

  const [policy, setPolicy] = useState<DlpPolicyConfig>(DEFAULT_DLP_POLICY);
  const [refreshingPolicy, setRefreshingPolicy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingHint, setStreamingHint] = useState<'on-device' | 'cloud'>('on-device');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [lastScannedText, setLastScannedText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const envStatus = useMemo(() => getFirebaseEnvStatus(), []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      const [nanoState, tabInfo] = await Promise.all([
        checkLocalModelAvailability(),
        getActiveTabInfo(),
      ]);
      if (!mounted) return;
      setLocalModelStatus(nanoState);
      setActiveTab(tabInfo);

      const runtime = getFirebaseRuntime();
      const loadedPolicy = await loadDlpPolicy(runtime?.app ?? null, false);
      if (mounted) setPolicy(loadedPolicy);
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const extraTerms = useMemo(
    () =>
      extraTermsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    [extraTermsText]
  );

  const matchedDomainRule = useMemo(
    () => matchesStrictLocalDomain(activeTab?.url, policy.strictLocalDomains),
    [activeTab, policy.strictLocalDomains]
  );

  const handleRefreshPolicy = async () => {
    setRefreshingPolicy(true);
    try {
      const runtime = getFirebaseRuntime();
      const refreshed = await loadDlpPolicy(runtime?.app ?? null, true);
      setPolicy(refreshed);
    } finally {
      setRefreshingPolicy(false);
    }
  };

  const handleWarmUpModel = async () => {
    if (localModelStatus === 'ready' || localModelStatus === 'unavailable') return;
    setDownloadPercent(0);
    setLocalModelStatus('downloading');
    try {
      const nextStatus = await warmUpLocalModel((ratio) => {
        setDownloadPercent(Math.round(ratio * 100));
      });
      setLocalModelStatus(nextStatus);
    } catch {
      setLocalModelStatus(await checkLocalModelAvailability());
    } finally {
      setDownloadPercent(null);
    }
  };

  const handleSelectSample = (sample: SampleDocument) => {
    setSelectedSampleId(sample.id);
    setPreset(sample.preset);
    setPasteText(sample.text);
    setSourceTab('paste');
    setErrorMsg(null);
    setResult(null);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setPasteText(text);
    setSelectedSampleId('');
    setSourceTab('paste');
    setErrorMsg(null);
  };

  const handleRunAnalysis = async (deepHighlightMode = false) => {
    setErrorMsg(null);
    setResult(null);
    setStreamingText('');
    setLoading(true);

    try {
      let inputText = pasteText;
      let pageUrl: string | null = activeTab?.url ?? null;

      if (sourceTab === 'page' || sourceTab === 'selection') {
        const extracted = await readActiveTabText(sourceTab);
        inputText = extracted.text;
        pageUrl = extracted.tab.url;
        setActiveTab(extracted.tab);
      } else {
        pageUrl = null;
      }

      setLastScannedText(inputText);

      const analysis = await analyzeDocument(inputText, {
        preset,
        routing,
        extraTerms,
        pageUrl,
        policy,
        useSemanticScrub,
        deepHighlightMode,
        onStreamText: (partial, hint) => {
          setStreamingText(partial);
          setStreamingHint(hint);
        },
      });

      setResult(analysis);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong while checking.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const activeCharCount = sourceTab === 'paste' ? pasteText.length : lastScannedText.length;

  const routeForecast = useMemo(() => {
    if (matchedDomainRule && sourceTab !== 'paste') {
      return `Locked to device for ${matchedDomainRule}`;
    }
    if (routing === 'local-only') return 'Stays on your device only';
    if (!policy.cloudEnabled) return 'Cloud paused by team rules';
    if (routing === 'force-cloud') return 'Will mask private info and ask cloud';
    if (routing === 'force-on-device') return 'Will run on your device';
    if (sourceTab === 'paste' && pasteText.length > policy.localCharLimit) {
      return 'Over local limit, will mask info and ask cloud';
    }
    if (localModelStatus === 'ready') return 'Starts on your device, cloud backup if needed';
    return 'Local model not ready, will mask info and ask cloud';
  }, [matchedDomainRule, sourceTab, routing, policy, pasteText.length, localModelStatus]);

  const localChipText = useMemo(() => {
    if (localModelStatus === 'ready') return 'Local AI ready';
    if (localModelStatus === 'downloading') {
      return downloadPercent !== null ? `Loading ${downloadPercent}%` : 'Downloading AI';
    }
    if (localModelStatus === 'downloadable') return 'Enable local AI';
    return 'Local AI off';
  }, [localModelStatus, downloadPercent]);

  const bridgeSourceText = sourceTab === 'paste' && pasteText.trim() ? pasteText : lastScannedText;

  return (
    <div className="veil-shell">
      <header className="veil-header">
        <div className="veil-brand">
          <div className="veil-logo-mark">
            <HugeiconsIcon icon={Shield01Icon} size={16} strokeWidth={1.9} />
          </div>
          <span className="veil-brand-title">Veil</span>
        </div>

        <div className="veil-header-actions">
          <button
            type="button"
            className={`status-pill ${localModelStatus === 'downloadable' ? 'clickable' : ''}`}
            onClick={handleWarmUpModel}
            title="Chrome built in Gemini Nano status"
          >
            <span className={`status-dot ${localModelStatus}`} />
            <span>{localChipText}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
          >
            <HugeiconsIcon icon={Settings02Icon} size={16} strokeWidth={1.7} />
          </button>
        </div>
      </header>

      <div className="mode-row">
        <div className="segmented" role="tablist" aria-label="Document type">
          <button
            type="button"
            role="tab"
            aria-selected={preset === 'contract'}
            className={`seg-btn ${preset === 'contract' ? 'active' : ''}`}
            onClick={() => setPreset('contract')}
          >
            <HugeiconsIcon icon={File02Icon} size={13} strokeWidth={1.7} />
            Contracts and bills
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={preset === 'incident'}
            className={`seg-btn ${preset === 'incident' ? 'active' : ''}`}
            onClick={() => setPreset('incident')}
          >
            <HugeiconsIcon icon={Bug01Icon} size={13} strokeWidth={1.7} />
            Code and logs
          </button>
        </div>

        <span className={`policy-badge ${matchedDomainRule || routing === 'local-only' ? 'locked' : ''}`}>
          <HugeiconsIcon icon={SecurityCheckIcon} size={12} strokeWidth={1.8} />
          {matchedDomainRule ? 'Site locked local' : routing === 'local-only' ? 'Local only' : 'Privacy shield on'}
        </span>
      </div>

      <section className="card">
        <nav className="nav-tabs" aria-label="Input source">
          <button
            type="button"
            className={`nav-tab ${sourceTab === 'page' ? 'active' : ''}`}
            onClick={() => setSourceTab('page')}
          >
            <HugeiconsIcon icon={Globe02Icon} size={14} strokeWidth={1.7} />
            This page
          </button>
          <button
            type="button"
            className={`nav-tab ${sourceTab === 'selection' ? 'active' : ''}`}
            onClick={() => setSourceTab('selection')}
          >
            <HugeiconsIcon icon={CursorMagicSelection02Icon} size={14} strokeWidth={1.7} />
            Selected
          </button>
          <button
            type="button"
            className={`nav-tab ${sourceTab === 'paste' ? 'active' : ''}`}
            onClick={() => setSourceTab('paste')}
          >
            <HugeiconsIcon icon={FileSearchIcon} size={14} strokeWidth={1.7} />
            Paste
          </button>
          <button
            type="button"
            className={`nav-tab ${sourceTab === 'bridge' ? 'active' : ''}`}
            onClick={() => setSourceTab('bridge')}
          >
            <HugeiconsIcon icon={CodeIcon} size={14} strokeWidth={1.7} />
            Other AI
          </button>
        </nav>

        {sourceTab === 'page' && (
          <div className="page-preview-box">
            <div className="page-title-line">{activeTab?.title || 'Ready to read open tab'}</div>
            <div className="page-url-line">
              {activeTab?.url || 'Open any webpage, bill, dashboard, or contract'}
            </div>
          </div>
        )}

        {sourceTab === 'selection' && (
          <div className="page-preview-box">
            <div className="page-title-line">Highlighted text on current tab</div>
            <div className="page-url-line">
              Select a paragraph, clause, or stack trace on the page before checking
            </div>
          </div>
        )}

        {sourceTab === 'paste' && (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0] ?? null;
              void handleFileChange(dropped);
            }}
          >
            <div className="sample-row">
              <select
                className="sample-select"
                aria-label="Try a sample document"
                value={selectedSampleId}
                onChange={(e) => {
                  const found = SAMPLE_DOCUMENTS.find((s) => s.id === e.target.value);
                  if (found) handleSelectSample(found);
                }}
              >
                <option value="">Try a sample document</option>
                {SAMPLE_DOCUMENTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="upload-link"
                onClick={() => fileInputRef.current?.click()}
              >
                <HugeiconsIcon icon={Upload01Icon} size={13} strokeWidth={1.8} />
                Load file
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.log,.json,.csv"
                hidden
                onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
              />
            </div>

            <textarea
              className="textarea-clean"
              placeholder="Paste a lease, hospital bill, contract, or error log, or drop a text file here"
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                setSelectedSampleId('');
              }}
            />
          </div>
        )}

        {sourceTab === 'bridge' ? (
          <AgentBridgeTab
            sourceText={bridgeSourceText}
            extraTerms={[...policy.orgRedactionTerms, ...extraTerms]}
            lastPlaceholderMap={result?.redaction.placeholderMap ?? {}}
          />
        ) : (
          <>
            <div className="action-meta">
              <span className="tnum">
                {sourceTab === 'paste'
                  ? `${activeCharCount.toLocaleString()} characters`
                  : 'Reads directly from tab'}
              </span>
              <span>{routeForecast}</span>
            </div>

            <div className="action-buttons">
              <button
                type="button"
                className="btn-primary"
                disabled={loading || (sourceTab === 'paste' && !pasteText.trim())}
                onClick={() => void handleRunAnalysis(false)}
              >
                <HugeiconsIcon icon={LaptopIcon} size={15} strokeWidth={1.8} />
                {loading ? 'Checking safely' : 'Check safely'}
              </button>

              {routing !== 'local-only' && !matchedDomainRule && policy.cloudEnabled && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={loading || (sourceTab === 'paste' && !pasteText.trim())}
                  onClick={() => void handleRunAnalysis(true)}
                  title="Scans masked text using cloud tools to mark risky lines on the page"
                >
                  <HugeiconsIcon icon={CursorMagicSelection02Icon} size={14} strokeWidth={1.8} />
                  Deep scan
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {errorMsg && (
        <div className="error-box" role="alert">
          <HugeiconsIcon icon={Alert02Icon} size={17} strokeWidth={1.8} />
          <div>{errorMsg}</div>
        </div>
      )}

      {(loading || result) && sourceTab !== 'bridge' ? (
        <ResultView
          result={
            result ?? {
              markdown: '',
              parsed: {
                summary: '',
                keyDetails: [],
                findings: [],
                questions: [],
                parsedCleanly: false,
                rawMarkdown: '',
              },
              source: streamingHint,
              durationMs: 0,
              payloadSent: null,
              redaction: {
                redactedText: '',
                matches: [],
                placeholderMap: {},
                stats: {
                  totalMatches: 0,
                  uniqueEntities: 0,
                  byCategory: {},
                  semanticEntitiesAdded: 0,
                },
              },
              routeReason: '',
              traceSteps: [],
              toolCallsCount: 0,
              estimatedCloudTokensSaved: 0,
              usedDirectLocalFallback: false,
            }
          }
          isStreaming={loading}
          streamingSourceHint={streamingHint}
          streamingMarkdown={streamingText}
        />
      ) : (
        sourceTab !== 'bridge' && (
          <section className="empty-hero">
            <div className="bot-stage">
              <div className="bots-trio">
                <LocalBot mood="happy" size={40} />
                <VaultBot mood="idle" size={38} />
                <CloudBot mood="shielded" size={40} />
              </div>

              <div className="figma-preview-frame">
                <span className="figma-handle tl" />
                <span className="figma-handle tr" />
                <span className="figma-handle bl" />
                <span className="figma-handle br" />
                <span>Names, keys, and numbers get swapped locally</span>
                <BotCursorTag label="Local Veil" color="#10B981" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
                <BotCursorTag label="Cloud sees tags only" color="#2563EB" />
              </div>
            </div>

            <div className="empty-copy">
              <h2>Read fine print and error logs without leaking them</h2>
              <p>
                Short text stays right inside Chrome on your machine. When a long file needs cloud help, Veil hides personal names, numbers, and API keys first, then puts them back for your eyes only.
              </p>
            </div>

            <div className="sample-grid">
              {SAMPLE_DOCUMENTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="sample-tile"
                  onClick={() => handleSelectSample(sample)}
                >
                  <span className="sample-tile-title">{sample.title}</span>
                  <span className="sample-tile-sub">{sample.subtitle}</span>
                </button>
              ))}
            </div>
          </section>
        )
      )}

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        routing={routing}
        onRoutingChange={setRouting}
        useSemanticScrub={useSemanticScrub}
        onToggleSemanticScrub={() => setUseSemanticScrub((prev) => !prev)}
        extraTermsText={extraTermsText}
        onExtraTermsChange={setExtraTermsText}
        theme={theme}
        onThemeChange={setTheme}
        policy={policy}
        envStatus={envStatus}
        onRefreshPolicy={handleRefreshPolicy}
        refreshingPolicy={refreshingPolicy}
      />
    </div>
  );
}
