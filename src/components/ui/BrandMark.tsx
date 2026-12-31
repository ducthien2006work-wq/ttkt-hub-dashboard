import React, { useId } from 'react';

interface BrandMarkProps {
  /** "badge" renders full gradient squircle icon; "glyph" renders white/ice emblem only. */
  variant?: 'badge' | 'glyph';
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  variant = 'badge',
  className = 'h-9 w-9',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `ttkt-bg-${uid}`;
  const glowId = `ttkt-glow-${uid}`;
  const w1Id = `ttkt-w1-${uid}`;
  const w2Id = `ttkt-w2-${uid}`;

  if (variant === 'glyph') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="64 64 384 384"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <g transform="translate(210 264) rotate(-14)">
          <rect x="-112" y="-34" width="44" height="68" rx="22" fill="#FFFFFF" fillOpacity="0.82" />
          <rect x="-56" y="28" width="38" height="92" rx="19" transform="rotate(14 -37 42)" fill="#FFFFFF" fillOpacity="0.9" />
          <path
            d="M-86 -36 C-86 -47 -77 -54 -66 -54 L-36 -54 C2 -54 44 -74 78 -102 C92 -114 114 -104 114 -85 L114 85 C114 104 92 114 78 102 C44 74 2 54 -36 54 L-66 54 C-77 54 -86 47 -86 36 Z"
            fill="#FFFFFF"
          />
          <rect x="94" y="-76" width="18" height="152" rx="9" fill="#DBEAFE" fillOpacity="0.95" />
        </g>
        <path
          d="M342 190 A64 64 0 0 1 362 276"
          stroke="#FFFFFF"
          strokeOpacity="0.96"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <path
          d="M378 148 A116 116 0 0 1 412 302"
          stroke="#E0F2FE"
          strokeOpacity="0.86"
          strokeWidth="24"
          strokeLinecap="round"
        />
        <path
          d="M418 52 C420.5 74 429 82.5 451 85 C429 87.5 420.5 96 418 118 C415.5 96 407 87.5 385 85 C407 82.5 415.5 74 418 52 Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-label="TTKT Hub"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-primary-hover, #1E3A8A)" />
          <stop offset="52%" stopColor="var(--brand-primary, #1D4ED8)" />
          <stop offset="100%" stopColor="var(--brand-accent, #06B6D4)" />
        </linearGradient>
        <radialGradient id={glowId} cx="22%" cy="18%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={w1Id} x1="330" y1="140" x2="420" y2="280" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={w2Id} x1="370" y1="100" x2="465" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.72" />
        </linearGradient>
      </defs>

      <rect width="512" height="512" rx="116" fill={`url(#${bgId})`} />
      <rect width="512" height="512" rx="116" fill={`url(#${glowId})`} />
      <rect x="6" y="6" width="500" height="500" rx="110" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="4" />

      <g transform="translate(210 264) rotate(-14)">
        <rect x="-112" y="-34" width="44" height="68" rx="22" fill="#BAE6FD" fillOpacity="0.95" />
        <rect x="-56" y="28" width="38" height="92" rx="19" transform="rotate(14 -37 42)" fill="#E0F2FE" />
        <path
          d="M-86 -36 C-86 -47 -77 -54 -66 -54 L-36 -54 C2 -54 44 -74 78 -102 C92 -114 114 -104 114 -85 L114 85 C114 104 92 114 78 102 C44 74 2 54 -36 54 L-66 54 C-77 54 -86 47 -86 36 Z"
          fill="#FFFFFF"
        />
        <rect x="94" y="-76" width="18" height="152" rx="9" fill="#DBEAFE" fillOpacity="0.92" />
      </g>

      <path
        d="M342 190 A64 64 0 0 1 362 276"
        stroke={`url(#${w1Id})`}
        strokeWidth="26"
        strokeLinecap="round"
      />
      <path
        d="M378 148 A116 116 0 0 1 412 302"
        stroke={`url(#${w2Id})`}
        strokeWidth="24"
        strokeLinecap="round"
      />
      <path
        d="M418 52 C420.5 74 429 82.5 451 85 C429 87.5 420.5 96 418 118 C415.5 96 407 87.5 385 85 C407 82.5 415.5 74 418 52 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
};
