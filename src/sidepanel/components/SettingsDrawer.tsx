import React, { useEffect } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { AiLockIcon, Cancel01Icon, RefreshIcon } from '@hugeicons/core-free-icons';
import type { RoutingPreference } from '../../ai/inference';
import type { DlpPolicyConfig, FirebaseEnvStatus } from '../../firebase';
import { Collapsible } from './Collapsible';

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
  onReplayTour: () => void;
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
  onReplayTour,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isLocalOnly = routing === 'local-only';

  return (
    <div
      className={`drawer-backdrop ${open ? 'open' : ''}`}
      aria-hidden={!open}
      onClick={onClose}
    >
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
              Blocks all cloud calls. Long text will stop instead of leaving Chrome.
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
            <div className="setting-label">Extra local privacy check</div>
            <div className="setting-desc">
              Lets Chrome local AI scan for secret names before any cloud step.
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
          <div className="setting-label">Where requests run</div>
          <div className="segmented" style={{ width: '100%' }}>
            {(
              [
                ['auto', 'Automatic'],
                ['force-on-device', 'Force local'],
                ['force-cloud', 'Force cloud'],
              ] as Array<[RoutingPreference, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`seg-btn ${routing === value ? 'active' : ''}`}
                style={{ flex: 1 }}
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
              style={{ flex: 1 }}
              onClick={() => onThemeChange('light')}
            >
              Light
            </button>
            <button
              type="button"
              className={`seg-btn ${theme === 'dark' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onThemeChange('dark')}
            >
              Dark
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <label htmlFor="extra-terms" className="setting-label">
            Words to always hide
          </label>
          <div className="setting-desc">
            Separate words or company names with commas.
          </div>
          <div className="custom-field">
            <span className="custom-field-icon">
              <HugeiconsIcon icon={AiLockIcon} size={14} strokeWidth={1.8} />
            </span>
            <input
              id="extra-terms"
              type="text"
              className="custom-input-el"
              placeholder="Acme Corp, Project Orion"
              value={extraTermsText}
              onChange={(e) => onExtraTermsChange(e.target.value)}
            />
            {extraTermsText && (
              <button
                type="button"
                className="custom-clear-btn"
                aria-label="Clear extra words"
                onClick={() => onExtraTermsChange('')}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        <div className="content-section">
          <Collapsible
            title="Team rules"
            defaultOpen={true}
            rightSlot={
              <button
                type="button"
                className="text-action"
                onClick={onRefreshPolicy}
                disabled={refreshingPolicy}
              >
                <HugeiconsIcon icon={RefreshIcon} size={13} strokeWidth={1.8} />
                {refreshingPolicy ? 'Refreshing' : 'Refresh'}
              </button>
            }
          >
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>
                Source: {policy.configSource === 'remote' ? 'Live from Firebase' : 'Built in defaults'}
              </div>
              <div className="tnum">
                Local limit: {policy.localCharLimit.toLocaleString()} characters
              </div>
              <div>Cloud model: {policy.cloudModel}</div>
              <div>Cloud help: {policy.cloudEnabled ? 'Allowed' : 'Paused by rule'}</div>
              <div>Local only sites: {policy.strictLocalDomains.join(', ') || 'None'}</div>
              {!envStatus.configured && (
                <div style={{ color: 'var(--cloud-fg)', marginTop: 4 }}>
                  Firebase keys are not in .env.local yet. Check SETUP.md for steps.
                </div>
              )}
              {policy.fetchError && (
                <div style={{ color: 'var(--text-muted)' }}>
                  Using cached rules right now.
                </div>
              )}
            </div>
          </Collapsible>
        </div>

        <div className="content-section">
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => {
              onClose();
              onReplayTour();
            }}
          >
            Replay welcome tour
          </button>
        </div>
      </aside>
    </div>
  );
};
