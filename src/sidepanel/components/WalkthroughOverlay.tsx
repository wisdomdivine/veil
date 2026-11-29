import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { CloudBot, LocalBot, VaultBot } from './PersonalityBots';

export interface TourStep {
  id: string;
  selector: string;
  title: string;
  body: string;
  bot: 'local' | 'vault' | 'cloud';
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'sources',
    selector: '[data-tour="sources"]',
    title: 'Pick what to check',
    body: 'Check the open page, selected text, a pasted file, or clean text before pasting into other AI tools.',
    bot: 'local',
  },
  {
    id: 'preset',
    selector: '[data-tour="preset"]',
    title: 'Choose your focus',
    body: 'Switch between contracts and bills or code and logs so Veil highlights the right risks.',
    bot: 'vault',
  },
  {
    id: 'check',
    selector: '[data-tour="check"]',
    title: 'Stay private by default',
    body: 'Short text stays inside Chrome on your machine. Longer text hides names and keys before cloud help.',
    bot: 'cloud',
  },
  {
    id: 'settings',
    selector: '[data-tour="settings"]',
    title: 'Your privacy controls',
    body: 'Lock Veil to this device only, add words to always hide, or refresh team rules anytime.',
    bot: 'vault',
  },
];

interface TargetRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface WalkthroughOverlayProps {
  open: boolean;
  onFinish: () => void;
}

function renderBot(actor: TourStep['bot']) {
  if (actor === 'local') return <LocalBot mood="working" size={34} />;
  if (actor === 'cloud') return <CloudBot mood="shielded" size={34} />;
  return <VaultBot mood="idle" size={34} />;
}

export const WalkthroughOverlay: React.FC<WalkthroughOverlayProps> = ({ open, onFinish }) => {
  // -1 = centered Welcome stage; 0..TOUR_STEPS.length-1 = spotlighted steps
  const [stepIndex, setStepIndex] = useState(-1);
  const [rect, setRect] = useState<TargetRect | null>(null);

  useEffect(() => {
    if (open) {
      setStepIndex(-1);
    }
  }, [open]);

  const activeStep = stepIndex >= 0 ? TOUR_STEPS[stepIndex] : null;

  const measureTarget = useCallback(() => {
    if (!open || !activeStep) {
      setRect(null);
      return;
    }
    const el = document.querySelector(activeStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const box = el.getBoundingClientRect();
    const pad = 6;
    setRect({
      left: Math.max(6, box.left - pad),
      top: Math.max(6, box.top - pad),
      width: box.width + pad * 2,
      height: box.height + pad * 2,
    });
  }, [open, activeStep]);

  useLayoutEffect(() => {
    if (!open || !activeStep) return;
    const el = document.querySelector(activeStep.selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    measureTarget();
    const raf = requestAnimationFrame(measureTarget);
    const timer = setTimeout(measureTarget, 260);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [open, activeStep, measureTarget]);

  useEffect(() => {
    if (!open) return;
    const onResizeOrScroll = () => measureTarget();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish();
      if (e.key === 'ArrowRight' && stepIndex < TOUR_STEPS.length - 1) {
        setStepIndex((i) => i + 1);
      }
      if (e.key === 'ArrowLeft' && stepIndex > -1) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, stepIndex, measureTarget, onFinish]);

  if (!open) return null;

  // Stage 0: Center screen Welcome + Bot
  if (stepIndex === -1) {
    return (
      <div className="tour-backdrop" role="dialog" aria-modal="true" aria-label="Welcome to Veil">
        <div className="tour-welcome-card">
          <div className="tour-welcome-bot">
            <LocalBot mood="happy" size={52} />
          </div>
          <h2 className="tour-title" style={{ textAlign: 'center', fontSize: 16 }}>
            Welcome to Veil
          </h2>
          <p className="tour-body" style={{ textAlign: 'center' }}>
            Understand leases, hospital bills, and error logs in plain words without exposing your private details.
          </p>
          <div className="tour-actions" style={{ justifyContent: 'center', marginTop: 6 }}>
            <button type="button" className="text-action" onClick={onFinish}>
              Skip
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ flex: '0 0 auto', padding: '0 18px', height: 36 }}
              onClick={() => setStepIndex(0)}
            >
              Show me around
            </button>
          </div>
        </div>
      </div>
    );
  }

  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 700;
  const placeAbove = rect ? rect.top > viewportH * 0.54 : false;
  const cardPositionStyle: React.CSSProperties = rect
    ? placeAbove
      ? { bottom: Math.max(16, viewportH - rect.top + 32) }
      : { top: Math.min(viewportH - 196, rect.top + rect.height + 32) }
    : { top: 120 };

  const arrowLeft = rect
    ? Math.min(
        Math.max(24, rect.left + rect.width * 0.5 - 12),
        (typeof window !== 'undefined' ? window.innerWidth : 380) - 48
      )
    : 48;
  const arrowTop = rect
    ? placeAbove
      ? rect.top - 28
      : rect.top + rect.height + 5
    : 92;

  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-label={activeStep?.title}>
      {rect ? (
        <div
          className="tour-spotlight"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      ) : (
        <div className="tour-backdrop-plain" />
      )}

      {rect && (
        <div
          className={`tour-arrow ${placeAbove ? 'point-down' : 'point-up'}`}
          style={{ left: arrowLeft, top: arrowTop }}
          aria-hidden="true"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 19V5M12 5L6.5 10.5M12 5L17.5 10.5"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {activeStep && (
        <div key={activeStep.id} className="tour-step-card" style={cardPositionStyle}>
          <div className="tour-step-head">
            {renderBot(activeStep.bot)}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="tour-step-count tnum">
                Step {stepIndex + 1} of {TOUR_STEPS.length}
              </div>
              <h3 className="tour-title">{activeStep.title}</h3>
            </div>
          </div>

          <p className="tour-body">{activeStep.body}</p>

          <div className="tour-footer">
            <div className="tour-dots" aria-hidden="true">
              {TOUR_STEPS.map((s, idx) => (
                <span key={s.id} className={`tour-dot ${idx === stepIndex ? 'active' : ''}`} />
              ))}
            </div>

            <div className="tour-actions">
              <button type="button" className="text-action" onClick={onFinish}>
                Skip
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: '0 0 auto', padding: '0 16px', height: 34, fontSize: 12.5 }}
                onClick={() => {
                  if (isLast) {
                    onFinish();
                  } else {
                    setStepIndex((i) => i + 1);
                  }
                }}
              >
                {isLast ? 'Done' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
