import React, { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Copy01Icon, Cursor01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import type { AnalyzeResult } from '../../ai/inference';
import type { FindingItem } from '../../ai/parser';
import { clearPageHighlights, highlightFindingOnActiveTab } from '../../chrome/pageBridge';
import type { EntityCategory } from '../../redact';
import { Collapsible } from './Collapsible';
import { CloudBot, LocalBot } from './PersonalityBots';

interface ResultViewProps {
  result: AnalyzeResult;
  isStreaming?: boolean;
  streamingSourceHint?: 'on-device' | 'cloud';
  streamingMarkdown?: string;
}

const CATEGORY_LABELS: Record<EntityCategory, [string, string]> = {
  PRIVATE_KEY: ['private key', 'private keys'],
  DB_URI: ['database login', 'database logins'],
  JWT: ['session token', 'session tokens'],
  API_KEY: ['API key', 'API keys'],
  EMAIL: ['email', 'emails'],
  IBAN: ['bank IBAN', 'bank IBANs'],
  SSN: ['national ID', 'national IDs'],
  CARD: ['card number', 'card numbers'],
  ACCOUNT: ['account number', 'account numbers'],
  PHONE: ['phone number', 'phone numbers'],
  IP_ADDR: ['IP address', 'IP addresses'],
  DOB: ['birth date', 'birth dates'],
  ADDRESS: ['street address', 'street addresses'],
  PERSON: ['name', 'names'],
  ORG_TERM: ['custom word', 'custom words'],
};

function cleanProse(text: string): string {
  return text
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/\s+\|\s+/g, ', ')
    .replace(/\u2022/g, '');
}

function summarizeHiddenItems(byCategory: Partial<Record<EntityCategory, number>>): string {
  const parts = (Object.entries(byCategory) as Array<[EntityCategory, number]>).map(
    ([cat, count]) => {
      const [singular, plural] = CATEGORY_LABELS[cat];
      return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
    }
  );
  if (parts.length === 0) return '';
  if (parts.length === 1) return `Hidden locally: ${parts[0]}.`;
  const last = parts.pop();
  return `Hidden locally: ${parts.join(', ')} and ${last}.`;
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
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [highlightNote, setHighlightNote] = useState<string | null>(null);
  const [hasActiveMarker, setHasActiveMarker] = useState(false);

  if (isStreaming) {
    const localStream = streamingSourceHint !== 'cloud';
    return (
      <div className="result-stack">
        <div className="result-head">
          {localStream ? <LocalBot mood="working" size={34} /> : <CloudBot mood="shielded" size={34} />}
          <div>
            <div className={`result-title ${localStream ? 'local' : 'cloud'}`}>
              {localStream ? 'Reading on your device' : 'Reading masked text in cloud'}
            </div>
            <div className="result-sub">Writing a plain explanation now.</div>
          </div>
        </div>

        {streamingMarkdown ? (
          <p className="summary-prose" style={{ whiteSpace: 'pre-wrap' }}>
            {cleanProse(streamingMarkdown)}
          </p>
        ) : (
          <div className="loading-bars" aria-hidden="true">
            <div className="loading-bar" style={{ width: '92%' }} />
            <div className="loading-bar" style={{ width: '78%', animationDelay: '150ms' }} />
            <div className="loading-bar" style={{ width: '64%', animationDelay: '300ms' }} />
          </div>
        )}
      </div>
    );
  }

  const isLocal = result.source === 'on-device';
  const durationLabel = `${(result.durationMs / 1000).toFixed(1)}s`;
  const hiddenSentence = summarizeHiddenItems(result.redaction.stats.byCategory);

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
      setHighlightNote('Could not find that exact line on the open tab. Open the page you checked to highlight it.');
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
    <div className="result-stack">
      <div className="result-head">
        {isLocal ? <LocalBot mood="happy" size={36} /> : <CloudBot mood="shielded" size={36} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className={`result-title ${isLocal ? 'local' : 'cloud'}`}>
            {isLocal ? 'Checked on your device' : 'Checked with cloud help'}
          </div>
          <div className="result-sub">
            {isLocal
              ? 'Nothing left your computer.'
              : `${result.redaction.stats.uniqueEntities} private items were hidden before sending, then put back for you.`}
          </div>
          {hiddenSentence && (
            <div className="result-sub" style={{ color: 'var(--text-muted)' }}>
              {hiddenSentence}
            </div>
          )}
        </div>
      </div>

      <Collapsible title={<span className="tnum">Worked for {durationLabel}</span>} defaultOpen={false}>
        <div className="trace-list">
          {result.traceSteps.map((step, idx) => (
            <div
              key={step.id}
              className="trace-node"
              style={{ animationDelay: `${idx * 45}ms` }}
            >
              <span className={`trace-dot ${step.actor}`} />
              <span className="trace-label">{step.label}</span>
              {step.detail && <span className="trace-detail">{step.detail}</span>}
            </div>
          ))}
          <div
            className="trace-node"
            style={{ animationDelay: `${result.traceSteps.length * 45}ms` }}
          >
            <span className="trace-dot local" />
            <span className="trace-label">Why it ran here</span>
            <span className="trace-detail">{result.routeReason}</span>
          </div>
        </div>
      </Collapsible>

      {result.parsed.parsedCleanly ? (
        <>
          {result.parsed.summary && (
            <section className="content-section">
              <Collapsible title="Summary" defaultOpen={true}>
                <p className="summary-prose">{cleanProse(result.parsed.summary)}</p>
              </Collapsible>
            </section>
          )}

          {result.parsed.keyDetails.length > 0 && (
            <section className="content-section">
              <Collapsible title="Key details" defaultOpen={true}>
                <ul className="clean-list">
                  {result.parsed.keyDetails.map((detail, i) => (
                    <li key={i}>{cleanProse(detail)}</li>
                  ))}
                </ul>
              </Collapsible>
            </section>
          )}

          {result.parsed.findings.length > 0 && (
            <section className="content-section">
              <Collapsible
                title="Things to watch"
                defaultOpen={true}
                rightSlot={
                  hasActiveMarker ? (
                    <button type="button" className="text-action" onClick={handleClearMarkers}>
                      <HugeiconsIcon icon={Cancel01Icon} size={13} strokeWidth={1.8} />
                      Clear markers
                    </button>
                  ) : undefined
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {highlightNote && <div className="quiet-note">{highlightNote}</div>}

                  {result.parsed.findings.map((item, idx) => (
                    <article
                      key={item.id}
                      className={`finding-row ${item.severity}`}
                      style={{ animationDelay: `${idx * 50}ms` }}
                    >
                      <div className="finding-top">
                        <span className="finding-title">{cleanProse(item.title)}</span>
                        <span className="finding-level">{SEVERITY_LABEL[item.severity]}</span>
                      </div>
                      {item.quote && <div className="finding-quote">"{cleanProse(item.quote)}"</div>}
                      <p className="finding-reason">{cleanProse(item.reason)}</p>
                      {item.quote && (
                        <button
                          type="button"
                          className="text-action"
                          style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
                          onClick={() => handleSpotOnPage(item)}
                        >
                          <HugeiconsIcon icon={Cursor01Icon} size={13} strokeWidth={1.8} />
                          Show on page
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              </Collapsible>
            </section>
          )}

          {result.parsed.questions.length > 0 && (
            <section className="content-section">
              <Collapsible title="Questions to ask" defaultOpen={true}>
                <ul className="clean-list">
                  {result.parsed.questions.map((q, i) => (
                    <li key={i}>{cleanProse(q)}</li>
                  ))}
                </ul>
              </Collapsible>
            </section>
          )}
        </>
      ) : (
        <section className="content-section">
          <Collapsible title="Explanation" defaultOpen={true}>
            <p className="summary-prose" style={{ whiteSpace: 'pre-wrap' }}>
              {cleanProse(result.markdown)}
            </p>
          </Collapsible>
        </section>
      )}

      <div className="content-section">
        <Collapsible title="See what went to the cloud" defaultOpen={false}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {result.payloadSent === null ? (
              <div className="quiet-note" style={{ color: 'var(--local-fg)' }}>
                Nothing was sent. Everything stayed inside Chrome.
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="quiet-note">
                    Exact masked text sent out. Double check before sharing elsewhere.
                  </span>
                  <button type="button" className="text-action" onClick={handleCopyPayload}>
                    <HugeiconsIcon icon={copiedPayload ? Tick02Icon : Copy01Icon} size={13} strokeWidth={1.8} />
                    {copiedPayload ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="payload-pre">{result.payloadSent}</pre>
              </>
            )}
          </div>
        </Collapsible>
      </div>

      {result.usedDirectLocalFallback && (
        <div className="quiet-note">
          Running local AI directly. Add your Firebase config from SETUP.md when you want cloud help and team rules.
        </div>
      )}

      <div className="footer-note">
        For information only. Not legal, medical, or financial advice.
      </div>
    </div>
  );
};
