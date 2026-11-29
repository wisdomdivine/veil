import React from 'react';

export type BotMood = 'idle' | 'working' | 'happy' | 'shielded';

interface BotProps {
  mood?: BotMood;
  size?: number;
}

/**
 * Local Bot: emerald dome character representing Gemini Nano on your machine.
 */
export const LocalBot: React.FC<BotProps> = ({ mood = 'idle', size = 38 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 44 44"
    fill="none"
    aria-hidden="true"
    className={mood === 'working' ? 'bot-bob' : undefined}
  >
    <path
      d="M8 29C8 17.954 14.268 10 22 10C29.732 10 36 17.954 36 29C36 33.418 32.418 36 28 36H16C11.582 36 8 33.418 8 29Z"
      fill="#34D399"
    />
    {mood === 'happy' ? (
      <>
        <path
          d="M15.5 23.5C16.2 21.5 18.8 21.5 19.5 23.5"
          stroke="#141414"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M24.5 23.5C25.2 21.5 27.8 21.5 28.5 23.5"
          stroke="#141414"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </>
    ) : (
      <>
        <rect x="16" y="20" width="3.6" height="6.2" rx="1.8" fill="#141414" />
        <rect x="24.4" y="20" width="3.6" height="6.2" rx="1.8" fill="#141414" />
      </>
    )}
  </svg>
);

/**
 * Vault Bot: clover character that hides names, numbers, and API keys before anything leaves.
 */
export const VaultBot: React.FC<BotProps> = ({ mood = 'idle', size = 36 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 44 44"
    fill="none"
    aria-hidden="true"
    className={mood === 'working' ? 'bot-bob' : undefined}
  >
    <rect x="9" y="9" width="16" height="16" rx="8" fill="#8B5CF6" />
    <rect x="19" y="9" width="16" height="16" rx="8" fill="#8B5CF6" />
    <rect x="9" y="19" width="16" height="16" rx="8" fill="#8B5CF6" />
    <rect x="19" y="19" width="16" height="16" rx="8" fill="#8B5CF6" />
    <circle cx="18.2" cy="22" r="2.2" fill="#141414" />
    <circle cx="25.8" cy="22" r="2.2" fill="#141414" />
  </svg>
);

/**
 * Cloud Bot: warm amber character wearing a privacy visor so it only reads hidden placeholders.
 */
export const CloudBot: React.FC<BotProps> = ({ mood = 'shielded', size = 38 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 44 44"
    fill="none"
    aria-hidden="true"
    className={mood === 'working' ? 'bot-bob' : undefined}
  >
    <circle cx="22" cy="22" r="14" fill="#FBBF24" />
    {mood === 'shielded' ? (
      <>
        <rect x="12" y="18" width="20" height="7" rx="3.5" fill="#141414" />
        <circle cx="17.5" cy="21.5" r="1.4" fill="#FBBF24" />
        <circle cx="26.5" cy="21.5" r="1.4" fill="#FBBF24" />
      </>
    ) : (
      <>
        <rect x="16" y="19" width="3.5" height="6" rx="1.75" fill="#141414" />
        <rect x="24.5" y="19" width="3.5" height="6" rx="1.75" fill="#141414" />
      </>
    )}
  </svg>
);

interface CursorTagProps {
  label: string;
  color: string;
}

export const BotCursorTag: React.FC<CursorTagProps> = ({ label, color }) => (
  <span className="floating-cursor">
    <svg width="13" height="13" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M2 2L15 8.5L9.5 10.5L7.5 16L2 2Z"
        fill={color}
        stroke="#FFFFFF"
        strokeWidth="1.5"
      />
    </svg>
    <span className="cursor-pill" style={{ backgroundColor: color }}>
      {label}
    </span>
  </span>
);
