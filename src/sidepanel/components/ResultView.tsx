import React, { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Cursor01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import type { AnalyzeResult } from '../../ai/inference';
import type { FindingItem } from '../../ai/parser';
import { clearPageHighlights, highlightFindingOnActiveTab } from '../../chrome/pageBridge';
import type { EntityCategory } from '../../redact';
import { CloudBot, LocalBot } from './PersonalityBots';

interface ResultViewProps {
  result: AnalyzeResult;
  isStreaming?: boolean;
  streamingSourceHint?: 'on-device' | 'cloud';
  streamingMarkdown?: string;
}

const CATEGORY_LABELS: Record<EntityCategory, string> = {
  PRIVATE_KEY: 'private key',
  DB_URI: 'database login',
  JWT: 'session token',
  API_KEY: 'API key',
  EMAIL: 'email',
  IBAN: 'bank IBAN',
  SSN: 'national ID',
  CARD: 'card number',
  ACCOUNT: 'account number',
  PHONE: 'phone number',
  IP_ADDR: 'IP address',
  DOB: 'birth date',
  ADDRESS: 'street address',
  PERSON: 'person name',
  ORG_TERM: 'custom word',
};

function pluralize(count: number, singular: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${singular}s`;
}

function cleanProse(text: string): string {
  return text
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/\s+\|\s+/g, ', ')
    .replace(/\u2022/g, '');
}

const SEVERITY_LABEL: Record<FindingItem['severity'], string> = {
  high: 'High risk',
  medium: 'Worth checking',
  low: 'Small note',
};

export const ResultView: React.FC<ResultViewProps> = ({
  result,
  isStreaming,
  streamingSourceHint,
  streamingMarkdown,
}) => {
  const [traceOpen, setTraceOpen] = useState(false);
  const [payloadOpen, setPayloadOpen] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [highlightNote, setHighlightNote] = useState<string | null>(null);
  const [hasActiveMarker, setHasActiveMarker] = useState(false);

  if (isStreaming) {
    const localStream = streamingSourceHint !== 'cloud';
    return (
      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {localStream ? <LocalBot mood="working" size={32} /> : <CloudBot mood="shielded" size={32} />}
          <div>
            <div className="result-banner-title" style={{ fontSize: 13 }}>
              {localStream ? 'Reading on your device' : 'Reading safe masked text in cloud'}
            </div>
            <div className="result-banner-sub">Writing plain summary now</div>
          </div>
        </div>
        <p className="summary-prose" style={{ whiteSpace: 'pre-wrap' }}>
          {streamingMarkdown ? cleanProse(streamingMarkdown) : 'Scanning your text privately'}
        </p>
      </div>
    );
  }

  const isLocal = result.source === 'on-device';
  const durationLabel = `${(result.durationMs / 1000).toFixed(1)}s`;
  const categoryEntries = Object.entries(result.redaction.stats.byCategory) as Array<
    [EntityCategory, number]
  >;

  const handleSpotOnPage = async (item: FindingItem) => {
    setHighlightNote(null);
    const { found } = await highlightFindingOnActiveTab({
      quote: item.quote,
      label: `Veil ${SEVERITY_LABEL[item.severity]}`,
      severity: item.severity,
    });
    if (found) {
      setHasActiveMarker(true);
      setHighlightNote(`Marked "${item.title}" directly on the open page.`);
    } else {
      setHighlightNote('Could not match that exact sentence on the open tab. Works best when reading from This page.');
    }
  };

  const handleClearMarkers = async () => {
    await clearPageHighlights();
    setHasActiveMarker(false);
    setHighlightNote(null);
  };

  const handleCopyPayload = async () => {
    if (!result.payloadSent) return;
    await navigator.clipboard.writeText(result.payloadSent);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 1800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Truthful Source Banner */}
      <div className={`result-banner ${isLocal ? 'local' : 'cloud'}`}>
        {isLocal ? <LocalBot mood="happy" size={40} /> : <CloudBot mood="shielded" size={40} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="result-banner-title">
            {isLocal ? 'Checked on your device' : 'Checked by cloud with private info hidden'}
          </div>
          <div className="result-banner-sub">
            {isLocal
              ? 'Nothing left your computer.'
              : `${result.redaction.stats.uniqueEntities} private items hidden before sending.`}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <span className="shield-chip tnum">{durationLabel}</span>
            {isLocal && result.estimatedCloudTokensSaved > 0 && (
              <span className="shield-chip tnum">
                Saved roughly {result.estimatedCloudTokensSaved} cloud tokens
              </span>
            )}
            {result.toolCallsCount > 0 && (
              <span className="shield-chip tnum">
                {pluralize(result.toolCallsCount, 'page marker')} found
              </span>
            )}
          </div>
        </div>
      </div>

      {/* What was hidden pills */}
      {categoryEntries.length > 0 && (
        <div className="shield-strip">
          {categoryEntries.map(([cat, count]) => (
            <span key={cat} className="shield-chip tnum">
              Hid {pluralize(count, CATEGORY_LABELS[cat])}
            </span>
          ))}
        </div>
      )}

      {/* Collapsible Work Trace (Screenshot 3 style) */}
      <div className="trace-wrap">
        <button
          type="button"
          className="trace-toggle"
          onClick={() => setTraceOpen((prev) => !prev)}
        >
          <span className="tnum">Worked for {durationLabel}</span>
          <HugeiconsIcon
            icon={traceOpen ? ArrowDown01Icon : ArrowRight01Icon}
            size={14}
            strokeWidth={1.8}
          />
        </button>

        {traceOpen && (
          <div className="trace-list">
            {result.traceSteps.map((step) => (
              <div key={step.id} className="trace-node">
                <span className={`trace-dot ${step.actor}`} />
                <span className="trace-label">{step.label}</span>
                {step.detail && <span className="trace-detail">{step.detail}</span>}
              </div>
            ))}
            <div className="trace-node">
              <span className="trace-dot local" />
              <span className="trace-label">Routing decision</span>
              <span className="trace-detail">{result.routeReason}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Parsed Output */}
      {result.parsed.parsedCleanly ? (
        <>
          {result.parsed.summary && (
            <section className="section-card">
              <h3 className="section-heading">Summary</h3>
              <p className="summary-prose">{cleanProse(result.parsed.summary)}</p>
            </section>
          )}

          {result.parsed.keyDetails.length > 0 && (
            <section className="section-card">
              <h3 className="section-heading">Key details</h3>
              <ul className="clean-list">
                {result.parsed.keyDetails.map((detail, i) => (
                  <li key={i}>{cleanProse(detail)}</li>
                ))}
              </ul>
            </section>
          )}

          {result.parsed.findings.length > 0 && (
            <section className="section-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 className="section-heading">Things to watch</h3>
                {hasActiveMarker && (
                  <button type="button" className="upload-link" onClick={handleClearMarkers}>
                    <HugeiconsIcon icon={Cancel01Icon} size={12} strokeWidth={1.8} />
                    Clear markers
                  </button>
                )}
              </div>

              {highlightNote && (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{highlightNote}</div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {result.parsed.findings.map((item) => (
                  <article key={item.id} className={`finding-card ${item.severity}`}>
                    <div className="finding-top">
                      <span className="finding-title">{cleanProse(item.title)}</span>
                      <span className="severity-tag">{SEVERITY_LABEL[item.severity]}</span>
                    </div>
                    {item.quote && <div className="finding-quote">"{cleanProse(item.quote)}"</div>}
                    <p className="finding-reason">{cleanProse(item.reason)}</p>
                    {item.quote && (
                      <button
                        type="button"
                        className="spot-btn"
                        onClick={() => handleSpotOnPage(item)}
                      >
                        <HugeiconsIcon icon={Cursor01Icon} size={13} strokeWidth={1.8} />
                        Spot on page
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {result.parsed.questions.length > 0 && (
            <section className="section-card">
              <h3 className="section-heading">Questions to ask</h3>
              <ul className="clean-list">
                {result.parsed.questions.map((q, i) => (
                  <li key={i}>{cleanProse(q)}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <section className="section-card">
          <h3 className="section-heading">Explanation</h3>
          <p className="summary-prose" style={{ whiteSpace: 'pre-wrap' }}>
            {cleanProse(result.markdown)}
          </p>
        </section>
      )}

      {/* Egress Inspector */}
      <div className="trace-wrap">
        <button
          type="button"
          className="trace-toggle"
          onClick={() => setPayloadOpen((prev) => !prev)}
        >
          <span>See what went to the cloud</span>
          <HugeiconsIcon
            icon={payloadOpen ? ArrowDown01Icon : ArrowRight01Icon}
            size={14}
            strokeWidth={1.8}
          />
        </button>

        {payloadOpen && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {result.payloadSent === null ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--local-fg)' }}>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={15} strokeWidth={1.8} />
                <span>Nothing was sent. Everything stayed inside Chrome.</span>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Exact safe text sent out. Masking is best effort so double check before sharing.
                  </span>
                  <button type="button" className="upload-link" onClick={handleCopyPayload}>
                    <HugeiconsIcon icon={copiedPayload ? Tick02Icon : Copy01Icon} size={12} strokeWidth={1.8} />
                    {copiedPayload ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="payload-pre">{result.payloadSent}</pre>
              </>
            )}
          </div>
        )}
      </div>

      {result.usedDirectLocalFallback && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
          Running local model directly. Add Firebase keys from SETUP.md when you want cloud backup and live rules.
        </div>
      )}

      <div className="footer-note">
        Informational summary only. Not legal, medical, or financial advice.
      </div>
    </div>
  );
};
