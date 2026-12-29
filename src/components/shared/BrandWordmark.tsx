import { BRAND_IDENTITY } from '../../lib/designTokens';

export interface BrandWordmarkProps {
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Clean text-based AJA Real Estate wordmark.
 * Preserves the real brand name without inventing an unauthorized emblem.
 * Designed so an official SVG/PNG logo asset can be swapped in directly later.
 */
export function BrandWordmark({
  compact = false,
  subtitle,
  size = 'md',
  className = '',
}: BrandWordmarkProps) {
  const titleClass =
    size === 'lg'
      ? 'text-2xl'
      : size === 'sm'
        ? 'text-base'
        : 'text-xl';

  if (compact) {
    return (
      <span
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--aja-accent)]/50 bg-[var(--aja-accent)]/10 font-display text-sm font-semibold tracking-wider text-[var(--aja-accent)] ${className}`}
        aria-label={BRAND_IDENTITY.name}
      >
        {BRAND_IDENTITY.shortMark}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap ${className}`}>
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--aja-accent)]/50 bg-[var(--aja-accent)]/10 font-display text-xs font-semibold tracking-wider text-[var(--aja-accent)]"
      >
        {BRAND_IDENTITY.shortMark}
      </span>
      <span className="flex flex-col leading-none">
        <span className={`font-display font-semibold tracking-tight text-[var(--aja-text)] ${titleClass}`}>
          {BRAND_IDENTITY.name}
        </span>
        {subtitle && (
          <span className="mt-0.5 font-sans text-[10px] font-medium tracking-wide text-[var(--aja-text-muted)]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
