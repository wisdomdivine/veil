import React, { useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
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
    <div className="result-stack" style={{ paddingTop: 4 }}>
      <div className="result-head">
        <VaultBot mood="idle" size={34} />
        <div>
          <div className="result-title">Share safely with other AI tools</div>
          <div className="result-sub">
            Hide names, keys, and emails before pasting into Claude, Cursor, or ChatGPT.
          </div>
        </div>
      </div>

      {scrubbed ? (
        <div className="workspace">
          <div className="sample-row">
            <span className="quiet-note tnum">
              {scrubbed.result.stats.uniqueEntities} private items hidden locally
            </span>
            <button type="button" className="text-action" onClick={handleCopySafe}>
              <HugeiconsIcon icon={copiedSafe ? Tick02Icon : Copy01Icon} size={13} strokeWidth={1.8} />
              {copiedSafe ? 'Copied safe text' : 'Copy safe text'}
            </button>
          </div>
          <pre className="payload-pre" style={{ maxHeight: 150 }}>
            {scrubbed.result.redactedText}
          </pre>
        </div>
      ) : (
        <div className="quiet-note">
          Check a page, pick a sample, or paste text in the Paste tab first.
        </div>
      )}

      <div className="content-section">
        <h3 className="section-heading">Put real details back</h3>
        <div className="quiet-note">
          Paste a reply from another AI tool that uses tags and Veil restores your real values in memory only.
        </div>
        <textarea
          className="textarea-clean"
          style={{ minHeight: 90 }}
          placeholder="Paste a reply with tags like [PERSON_1] or [API_KEY_1]"
          value={replyInput}
          onChange={(e) => setReplyInput(e.target.value)}
        />
        {restoredText && (
          <div className="workspace">
            <div className="sample-row">
              <span className="quiet-note">Restored on your computer</span>
              <button type="button" className="text-action" onClick={handleCopyRestored}>
                <HugeiconsIcon
                  icon={copiedRestored ? Tick02Icon : Copy01Icon}
                  size={13}
                  strokeWidth={1.8}
                />
                {copiedRestored ? 'Copied answer' : 'Copy answer'}
              </button>
            </div>
            <pre className="payload-pre" style={{ maxHeight: 150 }}>
              {restoredText}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
