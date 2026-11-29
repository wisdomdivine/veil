import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, RefreshIcon } from '@hugeicons/core-free-icons';
import type { RoutingPreference } from '../../ai/inference';
import type { DlpPolicyConfig, FirebaseEnvStatus } from '../../firebase';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  routing: RoutingPreference;
  onRoutingChange: (next: RoutingPreference) => void;
  useSemanticScrub: boolean;
  onToggleSemanticScrub: () => void;
  extraTermsText: string;
  onExtraTermsChange: (val: string) => void;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  policy: DlpPolicyConfig;
  envStatus: FirebaseEnvStatus;
  onRefreshPolicy: () => void;
  refreshingPolicy: boolean;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  routing,
  onRoutingChange,
  useSemanticScrub,
  onToggleSemanticScrub,
  extraTermsText,
  onExtraTermsChange,
  theme,
  onThemeChange,
  policy,
  envStatus,
  onRefreshPolicy,
  refreshingPolicy,
}) => {
  if (!open) return null;

  const isLocalOnly = routing === 'local-only';

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Settings">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Settings</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={1.8} />
          </button>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Stay on this device only</div>
            <div className="setting-desc">
              Blocks all cloud calls. Long docs will stop instead of leaving your browser.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isLocalOnly}
            className={`switch ${isLocalOnly ? 'on' : ''}`}
            onClick={() => onRoutingChange(isLocalOnly ? 'auto' : 'local-only')}
          >
            <span className="switch-knob" />
          </button>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Local AI extra privacy check</div>
            <div className="setting-desc">
              Uses Chrome local model to spot secret names before anything goes to cloud.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={useSemanticScrub}
            className={`switch ${useSemanticScrub ? 'on' : ''}`}
            onClick={onToggleSemanticScrub}
          >
            <span className="switch-knob" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="setting-label">Demo routing preference</div>
          <div className="segmented" style={{ width: '100%' }}>
            {(
              [
                ['auto', 'Auto'],
                ['force-on-device', 'Force local'],
                ['force-cloud', 'Force cloud'],
              ] as Array<[RoutingPreference, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`seg-btn ${routing === value ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => onRoutingChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="setting-label">Appearance</div>
          <div className="segmented" style={{ width: '100%' }}>
            <button
              type="button"
              className={`seg-btn ${theme === 'light' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onThemeChange('light')}
            >
              Light
            </button>
            <button
              type="button"
              className={`seg-btn ${theme === 'dark' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onThemeChange('dark')}
            >
              Dark
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="extra-terms" className="setting-label">
            Extra words to always hide
          </label>
          <div className="setting-desc">
            Separate words or company names with commas.
          </div>
          <input
            id="extra-terms"
            type="text"
            className="textarea-clean"
            style={{ minHeight: 38, resize: 'none' }}
            placeholder="Acme Corp, Project Orion"
            value={extraTermsText}
            onChange={(e) => onExtraTermsChange(e.target.value)}
          />
        </div>

        <div className="card" style={{ background: 'var(--bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="setting-label">Team rules</span>
            <button
              type="button"
              className="upload-link"
              onClick={onRefreshPolicy}
              disabled={refreshingPolicy}
            >
              <HugeiconsIcon icon={RefreshIcon} size={12} strokeWidth={1.8} />
              {refreshingPolicy ? 'Refreshing' : 'Refresh'}
            </button>
          </div>

          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div>
              Config source: <strong>{policy.configSource === 'remote' ? 'Live from Firebase' : 'Built in defaults'}</strong>
            </div>
            <div className="tnum">
              Local limit: <strong>{policy.localCharLimit.toLocaleString()} characters</strong>
            </div>
            <div>
              Cloud model: <strong>{policy.cloudModel}</strong>
            </div>
            <div>
              Cloud access: <strong>{policy.cloudEnabled ? 'Enabled' : 'Paused by rule'}</strong>
            </div>
            <div>
              Local only sites: {policy.strictLocalDomains.join(', ') || 'None'}
            </div>
            {!envStatus.configured && (
              <div style={{ color: 'var(--cloud-fg)', marginTop: 4 }}>
                Firebase keys not set in .env.local yet. Check SETUP.md for setup steps.
              </div>
            )}
            {policy.fetchError && (
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                Using cached rules right now.
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
