import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="15" fill="var(--accent)" />
    {/* Precision corner reticles */}
    <g stroke="var(--on-accent)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.92">
      <path d="M12 20v-4a4 4 0 0 1 4-4h4" />
      <path d="M44 12h4a4 4 0 0 1 4 4v4" />
      <path d="M52 44v4a4 4 0 0 1-4 4h-4" />
      <path d="M20 52h-4a4 4 0 0 1-4-4v-4" />
    </g>
    {/* Isometric stacked cases */}
    <path d="M32 18L46 25.2L32 32.4L18 25.2L32 18Z" fill="var(--on-accent)" />
    <path d="M18 25.2L32 32.4V44.8L18 37.6V25.2Z" fill="var(--on-accent)" fillOpacity="0.82" />
    <path d="M46 25.2L32 32.4V44.8L46 37.6V25.2Z" fill="var(--on-accent)" fillOpacity="0.56" />
    {/* Pallet base line */}
    <path d="M16 42.5L32 50.5L48 42.5" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
  </svg>
);
