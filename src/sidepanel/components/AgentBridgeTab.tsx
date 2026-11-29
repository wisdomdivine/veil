import React, { useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Copy01Icon, SecurityCheckIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { redactDocument, rehydrateWithMap } from '../../redact';
import { VaultBot } from './PersonalityBots';

interface AgentBridgeTabProps {
  sourceText: string;
  extraTerms: string[];
  lastPlaceholderMap: Record<string, string>;
}

export const AgentBridgeTab: React.FC<AgentBridgeTabProps> = ({
  sourceText,
  extraTerms,
  lastPlaceholderMap,
}) => {
  const [replyInput, setReplyInput] = useState('');
  const [copiedSafe, setCopiedSafe] = useState(false);
  const [copiedRestored, setCopiedRestored] = useState(false);

  const scrubbed = useMemo(() => {
    if (!sourceText.trim()) return null;
    return redactDocument(sourceText, { extraTerms });
  }, [sourceText, extraTerms]);

  const activeMap = useMemo(() => {
    return {
      ...lastPlaceholderMap,
      ...(scrubbed?.result.placeholderMap ?? {}),
    };
  }, [lastPlaceholderMap, scrubbed]);

  const restoredText = useMemo(() => {
    if (!replyInput.trim()) return '';
    return rehydrateWithMap(replyInput, activeMap);
  }, [replyInput, activeMap]);

  const handleCopySafe = async () => {
    if (!scrubbed) return;
    await navigator.clipboard.writeText(scrubbed.result.redactedText);
    setCopiedSafe(true);
    setTimeout(() => setCopiedSafe(false), 1800);
  };

  const handleCopyRestored = async () => {
    if (!restoredText) return;
    await navigator.clipboard.writeText(restoredText);
    setCopiedRestored(true);
    setTimeout(() => setCopiedRestored(false), 1800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <VaultBot mood="idle" size={32} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Safe copy for other AI tools</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Scrub names, keys, and emails locally before pasting into Claude, Cursor, or ChatGPT.
            </div>
          </div>
        </div>

        {scrubbed ? (
          <>
            <div className="action-meta">
              <span className="tnum">
                {scrubbed.result.stats.uniqueEntities} private items hidden locally
              </span>
              <button type="button" className="upload-link" onClick={handleCopySafe}>
                <HugeiconsIcon icon={copiedSafe ? Tick02Icon : Copy01Icon} size={13} strokeWidth={1.8} />
                {copiedSafe ? 'Copied safe text' : 'Copy safe text'}
              </button>
            </div>
            <pre className="payload-pre" style={{ maxHeight: 130 }}>
              {scrubbed.result.redactedText}
            </pre>
          </>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Open a page, pick a sample, or paste text in the other tabs first.
          </div>
        )}
      </div>

      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <HugeiconsIcon icon={SecurityCheckIcon} size={16} strokeWidth={1.7} />
          <span style={{ fontSize: 13, fontWeight: 600 }}>Put real details back</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          Paste a reply from another AI tool with placeholder tags and Veil restores your real values in memory only.
        </div>
        <textarea
          className="textarea-clean"
          style={{ minHeight: 84 }}
          placeholder="Paste a reply containing tags like [PERSON_1] or [API_KEY_1]"
          value={replyInput}
          onChange={(e) => setReplyInput(e.target.value)}
        />
        {restoredText && (
          <>
            <div className="action-meta">
              <span>Restored locally</span>
              <button type="button" className="upload-link" onClick={handleCopyRestored}>
                <HugeiconsIcon
                  icon={copiedRestored ? Tick02Icon : Copy01Icon}
                  size={13}
                  strokeWidth={1.8}
                />
                {copiedRestored ? 'Copied answer' : 'Copy answer'}
              </button>
            </div>
            <pre className="payload-pre" style={{ maxHeight: 130 }}>
              {restoredText}
            </pre>
          </>
        )}
      </div>
    </div>
  );
};
