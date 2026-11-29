import React from 'react';

export type VeilLogoVariant = 'black' | 'white' | 'color' | 'badge';

interface VeilLogoProps {
  variant?: VeilLogoVariant;
  size?: number;
}

export const VeilLogo: React.FC<VeilLogoProps> = ({ variant = 'color', size = 24 }) => {
  if (variant === 'badge') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#34D399" />
        <path
          fill="#141414"
          d="M20 15 H38.5 L24.5 36.5 H50 V41.5 C50 45.642 46.642 49 42.5 49 H21.5 C17.358 49 14 45.642 14 41.5 V21 C14 17.686 16.686 15 20 15 Z"
        />
        <path
          fill="#141414"
          d="M43.5 15 H45.5 C47.985 15 50 17.015 50 19.5 V31.5 H32.5 Z"
        />
      </svg>
    );
  }

  const primary = variant === 'white' ? '#FFFFFF' : '#141414';
  const accent = variant === 'color' ? '#10B981' : primary;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        fill={primary}
        d="M16 10 H40 L22 37 H56 V44 C56 49.523 51.523 54 46 54 H18 C12.477 54 8 49.523 8 44 V18 C8 13.582 11.582 10 16 10 Z"
      />
      <path
        fill={accent}
        d="M47 10 H50 C53.314 10 56 12.686 56 16 V31 H33 Z"
      />
    </svg>
  );
};
