import type { CSSProperties } from 'react';
import type { BrandLogoVariant } from './brandLogoPaths';
import './BrandLogo.css';

export type { BrandLogoVariant };

type BrandLogoProps = {
  height?: number;
  variant?: BrandLogoVariant;
  className?: string;
  /** Sem width/height inline — use CSS (ex.: hero full-bleed). */
  noFixedDimensions?: boolean;
};

function lockupTone(variant: BrandLogoVariant): 'light' | 'dark' {
  if (variant === 'purple' || variant === 'black' || variant === 'lime') return 'dark';
  return 'light';
}

/** Lockup tipográfico movly.saúde (este app é exclusivo da vertical saúde). */
export function BrandLogo({
  height = 32,
  variant = 'purple',
  className,
  noFixedDimensions = false,
}: BrandLogoProps) {
  const tone = lockupTone(variant);
  const classes = [
    'health-brand-lockup',
    `health-brand-lockup--${tone}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const style: CSSProperties | undefined = noFixedDimensions
    ? undefined
    : { fontSize: `${Math.max(18, Math.round(height * 0.48))}px` };

  return (
    <span className={classes} role="img" aria-label="movly.saúde" style={style}>
      <span className="health-brand-movly">movly</span>
      <span className="health-brand-dot">.</span>
      <span className="health-brand-saude">saúde</span>
    </span>
  );
}

type BrandMarkProps = {
  size?: number;
  tone?: 'purple' | 'lime';
  className?: string;
  bg?: string;
  fg?: string;
};

export function BrandMark({ size = 40, className }: BrandMarkProps) {
  const style: CSSProperties = {
    width: size,
    height: size,
  };

  return (
    <img
      src="/branding/movly-saude-app-icon.png"
      alt="movly.saúde"
      width={size}
      height={size}
      className={['brand-mark-img', className].filter(Boolean).join(' ')}
      style={style}
      decoding="async"
    />
  );
}

export function BrandGradients() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="movly-fill-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#89b4e0" />
          <stop offset="1" stopColor="#2350c8" />
        </linearGradient>
        <linearGradient id="movly-fill-purple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2350c8" />
          <stop offset="1" stopColor="#0e2a66" />
        </linearGradient>
      </defs>
    </svg>
  );
}