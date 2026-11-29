import { useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CodeIcon,
  CursorMagicSelection02Icon,
  FileSearchIcon,
  Globe02Icon,
  Settings02Icon,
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
import { CustomSelect } from './components/CustomSelect';
import { CloudBot, LocalBot, VaultBot } from './components/PersonalityBots';
import { ResultView } from './components/ResultView';
import { SettingsDrawer } from './components/SettingsDrawer';
import { VeilLogo } from './components/VeilLogo';
import { WalkthroughOverlay } from './components/WalkthroughOverlay';

type SourceTab = 'page' | 'selection' | 'paste' | 'bridge';
const TOUR_STORAGE_KEY = 'veil_tour_completed_v1';

const PRESET_COPY: Record<
  AnalysisPreset,
  {
    samplePlaceholder: string;
    pastePlaceholder: string;
    pageHint: string;
    selectionHint: string;
    emptyHeadline: string;
    emptyBody: string;
  }
> = {
  contract: {
    samplePlaceholder: 'Try a contract sample',
    pastePlaceholder: 'Paste a lease, hospital bill, contract, or policy here',
    pageHint: 'Focuses on costs, renewal traps, deadlines, and fine print.',
    selectionHint: 'Highlight a clause, bill section, or fine print on the open tab first.',
    emptyHeadline: 'Understand leases, bills, and contracts without sharing secrets',
    emptyBody:
      'Short documents stay inside Chrome on your device. Longer agreements hide names, accounts, and addresses before cloud help.',
  },
  incident: {
    samplePlaceholder: 'Try a log sample',
    pastePlaceholder: 'Paste an error log, stack trace, config file, or support ticket here',
    pageHint: 'Focuses on root causes, leaked keys, failing services, and fixes.',
    selectionHint: 'Highlight an error message, log block, or config snippet on the open tab first.',
    emptyHeadline: 'Debug stack traces and error dumps without leaking keys or logins',
    emptyBody:
      'Short logs stay inside Chrome on your device. Longer dumps hide tokens, database strings, and user emails before cloud help.',
  },
};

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
  const [tourOpen, setTourOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const envStatus = useMemo(() => getFirebaseEnvStatus(), []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;

    async function checkFirstRunTour() {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          const data = await chrome.storage.local.get(TOUR_STORAGE_KEY);
          if (mounted && !data[TOUR_STORAGE_KEY]) {
            setTourOpen(true);
          }
          return;
        }
        if (mounted && !localStorage.getItem(TOUR_STORAGE_KEY)) {
          setTourOpen(true);
        }
      } catch {
        // Ignore storage read issues
      }
    }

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

    void checkFirstRunTour();
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const handleFinishTour = () => {
    setTourOpen(false);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        void chrome.storage.local.set({ [TOUR_STORAGE_KEY]: true });
      } else {
        localStorage.setItem(TOUR_STORAGE_KEY, '1');
      }
    } catch {
      // Ignore storage write issues
    }
  };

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

  const presetCopy = PRESET_COPY[preset];

  const filteredSamples = useMemo(
    () => SAMPLE_DOCUMENTS.filter((sample) => sample.preset === preset),
    [preset]
  );

  const sampleOptions = useMemo(
    () =>
      filteredSamples.map((sample) => ({
        value: sample.id,
        label: sample.title,
        hint: sample.subtitle,
      })),
    [filteredSamples]
  );

  const handlePresetChange = (nextPreset: AnalysisPreset) => {
    if (nextPreset === preset) return;
    setPreset(nextPreset);
    setErrorMsg(null);
    if (selectedSampleId) {
      const currentSample = SAMPLE_DOCUMENTS.find((sample) => sample.id === selectedSampleId);
      if (currentSample && currentSample.preset !== nextPreset) {
        setSelectedSampleId('');
        setPasteText('');
        setResult(null);
      }
    }
  };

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

  const localStatusLabel = useMemo(() => {
    if (localModelStatus === 'ready') return 'Local ready';
    if (localModelStatus === 'downloading') {
      return downloadPercent !== null ? `Loading ${downloadPercent}%` : 'Downloading';
    }
    if (localModelStatus === 'downloadable') return 'Enable local AI';
    return 'Cloud mode';
  }, [localModelStatus, downloadPercent]);

  const bridgeSourceText = pasteText.trim() ? pasteText : lastScannedText;

  return (
    <div className="veil-shell">
      <header className="veil-header">
        <div className="veil-brand">
          <VeilLogo variant={theme === 'dark' ? 'white' : 'color'} size={22} />
          <span className="veil-brand-title">Veil</span>
        </div>

        <div className="veil-header-actions">
          <button
            type="button"
            className={`status-text ${localModelStatus === 'downloadable' ? 'clickable' : ''}`}
            onClick={handleWarmUpModel}
          >
            {localStatusLabel}
          </button>

          <button
            type="button"
            data-tour="settings"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
          >
            <HugeiconsIcon icon={Settings02Icon} size={17} strokeWidth={1.7} />
          </button>
        </div>
      </header>

      <nav className="nav-tabs" data-tour="sources" aria-label="Input source">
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

      {sourceTab === 'bridge' ? (
        <AgentBridgeTab
          sourceText={bridgeSourceText}
          extraTerms={[...policy.orgRedactionTerms, ...extraTerms]}
          lastPlaceholderMap={result?.redaction.placeholderMap ?? {}}
        />
      ) : (
        <>
          <div key={sourceTab} className="workspace tab-stage">
            <div className="preset-strip" data-tour="preset" role="tablist" aria-label="What are you checking">
              <button
                type="button"
                role="tab"
                aria-selected={preset === 'contract'}
                className={`preset-link ${preset === 'contract' ? 'active' : ''}`}
                onClick={() => handlePresetChange('contract')}
              >
                Contracts and bills
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={preset === 'incident'}
                className={`preset-link ${preset === 'incident' ? 'active' : ''}`}
                onClick={() => handlePresetChange('incident')}
              >
                Code and logs
              </button>
            </div>

            {sourceTab === 'page' && (
              <div key={`page-${preset}`} className="preset-fade" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div className="page-line">
                  {activeTab?.title || 'Open any page you want Veil to explain'}
                </div>
                <div className="quiet-note">{presetCopy.pageHint}</div>
              </div>
            )}

            {sourceTab === 'selection' && (
              <div key={`selection-${preset}`} className="quiet-note preset-fade">
                {presetCopy.selectionHint}
              </div>
            )}

            {sourceTab === 'paste' && (
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleFileChange(dropped);
                }}
              >
                <div className="sample-row">
                  <CustomSelect
                    ariaLabel={presetCopy.samplePlaceholder}
                    value={selectedSampleId}
                    placeholder={presetCopy.samplePlaceholder}
                    options={sampleOptions}
                    onChange={(val) => {
                      const found = SAMPLE_DOCUMENTS.find((s) => s.id === val);
                      if (found) handleSelectSample(found);
                    }}
                  />

                  <button
                    type="button"
                    className="text-action"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <HugeiconsIcon icon={Upload01Icon} size={14} strokeWidth={1.8} />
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

                <div className="custom-textarea-shell">
                  <textarea
                    className="custom-textarea-el"
                    placeholder={presetCopy.pastePlaceholder}
                    value={pasteText}
                    onChange={(e) => {
                      setPasteText(e.target.value);
                      setSelectedSampleId('');
                    }}
                  />
                  <div className="custom-textarea-foot">
                    <span className="quiet-note tnum">
                      {activeCharCount.toLocaleString()} characters
                    </span>
                    {pasteText && (
                      <button
                        type="button"
                        className="text-action"
                        style={{ padding: '3px 7px' }}
                        onClick={() => {
                          setPasteText('');
                          setSelectedSampleId('');
                        }}
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={12} strokeWidth={1.8} />
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {matchedDomainRule && sourceTab !== 'paste' && (
              <div className="quiet-note" style={{ color: 'var(--local-fg)' }}>
                Your team rules keep {matchedDomainRule} strictly on your device.
              </div>
            )}

            <div className="action-row" data-tour="check">
              <button
                type="button"
                className="btn-primary"
                disabled={loading || (sourceTab === 'paste' && !pasteText.trim())}
                onClick={() => void handleRunAnalysis(false)}
              >
                {loading ? 'Checking safely' : 'Check safely'}
              </button>

              {routing !== 'local-only' && !matchedDomainRule && policy.cloudEnabled && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={loading || (sourceTab === 'paste' && !pasteText.trim())}
                  onClick={() => void handleRunAnalysis(true)}
                >
                  Deep scan
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="error-line" role="alert">
              <HugeiconsIcon icon={Alert02Icon} size={16} strokeWidth={1.8} />
              <div>{errorMsg}</div>
            </div>
          )}

          {loading || result ? (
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
            <section key={preset} className="empty-space preset-fade">
              <div className="bots-row">
                {preset === 'incident' ? (
                  <>
                    <VaultBot mood="shielded" size={34} />
                    <LocalBot mood="working" size={32} />
                    <CloudBot mood="shielded" size={34} />
                  </>
                ) : (
                  <>
                    <LocalBot mood="happy" size={34} />
                    <VaultBot mood="idle" size={32} />
                    <CloudBot mood="shielded" size={34} />
                  </>
                )}
              </div>

              <div>
                <h2 className="empty-headline">{presetCopy.emptyHeadline}</h2>
                <p className="empty-body">{presetCopy.emptyBody}</p>
              </div>

              <div className="sample-links">
                {filteredSamples.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    className="sample-link-row"
                    onClick={() => handleSelectSample(sample)}
                  >
                    <span>{sample.title}</span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.8} />
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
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
        onReplayTour={() => {
          setSourceTab('page');
          setTourOpen(true);
        }}
      />

      <WalkthroughOverlay open={tourOpen} onFinish={handleFinishTour} />
    </div>
  );
}
