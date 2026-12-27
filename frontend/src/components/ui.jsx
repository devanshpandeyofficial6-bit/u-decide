import { useState, useEffect } from 'react';

export function PageHeader({ eyebrow, title, sub, action }) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-[var(--color-border)] pb-6 sm:flex-row sm:items-end sm:justify-between fade-up">
      <div>
        {eyebrow && (
          <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--color-muted)]">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-3xl sm:text-5xl font-medium leading-[1.06] tracking-tight text-[var(--color-fg)]">
          {title}
        </h1>
        {sub && <p className="mt-2.5 max-w-xl text-sm text-[var(--color-muted)] leading-relaxed">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-fg)]/80">{label}</span>
        {hint && <span className="text-[11px] text-[var(--color-muted)]">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

const inputCls =
  'w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fg)] placeholder-[var(--color-muted)]/60 outline-none transition focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-mint)]/35';

export function Input({ className = '', ...props }) {
  return <input {...props} className={`${inputCls} ${className}`} />;
}
export function Textarea({ className = '', ...props }) {
  return <textarea {...props} className={`${inputCls} resize-none ${className}`} />;
}
export function Select({ className = '', children, ...props }) {
  return (
    <select {...props} className={`${inputCls} ${className}`}>
      {children}
    </select>
  );
}

export function Button({ variant = 'primary', size = 'md', className = '', children, ...rest }) {
  const sizes = {
    sm: 'px-4 py-2 text-[11px] tracking-[0.14em]',
    md: 'px-6 py-2.5 text-[11px] tracking-[0.16em]',
    lg: 'px-8 py-3.5 text-xs tracking-[0.18em]',
  };
  const base =
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-[4px] font-semibold uppercase transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/50 disabled:opacity-45 disabled:cursor-not-allowed';
  const variants = {
    primary: 'btn-grad',
    amber: 'btn-amber',
    outline:
      'border border-[var(--color-fg)]/25 bg-transparent text-[var(--color-fg)] hover:border-[var(--color-fg)] hover:bg-[var(--color-surface-mint)]/60',
    mint:
      'border border-[var(--color-accent)]/30 bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)] hover:border-[var(--color-accent)]',
    danger:
      'border border-[var(--color-sale)]/35 bg-transparent text-[var(--color-sale)] hover:border-[var(--color-sale)] hover:bg-[var(--color-sale)]/8',
    ghost: 'text-[var(--color-muted)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-mint)]/60',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Badge({ tone = 'teal', children, className = '' }) {
  const tones = {
    teal: 'border-[var(--color-accent)]/20 bg-[var(--color-mint-soft)]/80 text-[var(--color-accent-deep)]',
    amber: 'border-[var(--color-amber)]/25 bg-[var(--color-amber-soft)] text-[var(--color-amber-deep)]',
    neutral: 'border-[var(--color-border)] bg-[var(--color-card)]/95 text-[var(--color-fg)]/80',
    sale: 'border-[var(--color-sale)]/25 bg-[var(--color-sale)]/10 text-[var(--color-sale)]',
    solidTeal: 'border-transparent bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]',
    solidAmber: 'border-transparent bg-[var(--color-amber)] text-[#FAF7F2]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function ErrorText({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-2.5 rounded-xl border border-[var(--color-sale)]/25 bg-[var(--color-sale)]/8 px-3.5 py-2 text-sm font-medium text-[var(--color-sale)]">
      {children}
    </p>
  );
}

export function EmptyState({ icon, title, description, action, children }) {
  return (
    <div className="glass fade-up flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--color-mint)]/70 bg-[var(--color-surface-mint)] text-[var(--color-accent)] shadow-inner">
        {icon || (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
            <line x1="7" y1="7" x2="7.01" y2="7" />
          </svg>
        )}
      </div>
      {title && <h3 className="font-display text-xl text-[var(--color-fg)]">{title}</h3>}
      {description && <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--color-muted)]">{description}</p>}
      {children && <div className="mt-2 max-w-md text-sm text-[var(--color-muted)]">{children}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-14" role="status" aria-label="Loading">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-mint)] border-t-[var(--color-accent)]" />
    </div>
  );
}

/* Exact-dimension skeleton loaders to prevent layout shift (CLS) */
export function ListingCardSkeleton() {
  return (
    <div className="editorial-card" aria-hidden="true">
      <div className="skeleton editorial-card-media aspect-[4/5] w-full" />
      <div className="space-y-2 px-1 pt-3 pb-1">
        <div className="skeleton h-3.5 w-3/4 rounded-[4px]" />
        <div className="skeleton h-3 w-1/2 rounded-[4px]" />
        <div className="flex items-center justify-between pt-1">
          <div className="skeleton h-4 w-20 rounded-[4px]" />
          <div className="skeleton h-4 w-14 rounded-[4px]" />
        </div>
      </div>
    </div>
  );
}

export function ListingGridSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Loading listings">
      {Array.from({ length: count }).map((_, i) => (
        <ListingCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ListingDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8" role="status" aria-label="Loading listing details">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="glass rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="skeleton aspect-[16/10] w-full rounded-2xl" />
          <div className="skeleton h-5 w-24 rounded-full" />
          <div className="skeleton h-8 w-4/5 rounded-lg" />
          <div className="skeleton h-9 w-36 rounded-lg" />
          <div className="space-y-2 pt-2">
            <div className="skeleton h-4 w-full rounded" />
            <div className="skeleton h-4 w-5/6 rounded" />
            <div className="skeleton h-4 w-2/3 rounded" />
          </div>
          <div className="flex gap-3 pt-4">
            <div className="skeleton h-11 w-32 rounded-full" />
            <div className="skeleton h-11 w-32 rounded-full" />
          </div>
        </div>
        <div className="glass h-[520px] rounded-3xl p-6 flex flex-col gap-4">
          <div className="skeleton h-6 w-48 rounded" />
          <div className="flex-1 space-y-3">
            <div className="skeleton h-12 w-3/5 rounded-2xl" />
            <div className="skeleton ml-auto h-12 w-2/3 rounded-2xl" />
            <div className="skeleton h-12 w-1/2 rounded-2xl" />
          </div>
          <div className="skeleton h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ListRowSkeleton({ count = 3 }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading items">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="glass flex items-center gap-4 rounded-2xl p-4">
          <div className="skeleton h-14 w-14 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-2/3 rounded" />
            <div className="skeleton h-3.5 w-1/3 rounded" />
          </div>
          <div className="skeleton h-8 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ImageWithFallback({
  src,
  alt = '',
  className = '',
  imgClassName = '',
  eager = false,
}) {
  const [status, setStatus] = useState(src ? 'loading' : 'empty');

  useEffect(() => {
    setStatus(src ? 'loading' : 'empty');
  }, [src]);

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[var(--color-surface-mint)]/70 ${className}`}>
      {status !== 'empty' && status !== 'error' && (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'auto'}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`h-full w-full object-cover transition-opacity duration-500 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      )}
      {status === 'loading' && <div className="skeleton absolute inset-0" />}
      {(status === 'empty' || status === 'error') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--color-accent)]/40">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em]">
            {status === 'error' ? 'Unavailable' : 'No photo'}
          </span>
        </div>
      )}
    </div>
  );
}

export function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total, hasPrev, hasNext } = pagination;

  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let p = start; p <= end; p += 1) pages.push(p);

  return (
    <div className="mt-10 flex flex-col items-center justify-between gap-4 sm:flex-row">
      <p className="text-xs font-medium text-[var(--color-muted)]">
        Showing page <span className="font-mono font-semibold text-[var(--color-fg)]">{page}</span> of{' '}
        <span className="font-mono font-semibold text-[var(--color-fg)]">{totalPages}</span> ({total} items)
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPrev}
          onClick={() => onPageChange(page - 1)}
        >
          ← Prev
        </Button>
        {start > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="h-8 min-w-8 rounded-full px-2.5 text-xs font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-mint)]"
            >
              1
            </button>
            {start > 2 && <span className="px-1 text-xs text-[var(--color-muted)]">…</span>}
          </>
        )}
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`h-8 min-w-8 cursor-pointer rounded-full px-2.5 text-xs font-semibold transition ${
              p === page
                ? 'btn-grad'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-surface-mint)] hover:text-[var(--color-fg)]'
            }`}
          >
            {p}
          </button>
        ))}
        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span className="px-1 text-xs text-[var(--color-muted)]">…</span>}
            <button
              type="button"
              onClick={() => onPageChange(totalPages)}
              className="h-8 min-w-8 rounded-full px-2.5 text-xs font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-mint)]"
            >
              {totalPages}
            </button>
          </>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasNext}
          onClick={() => onPageChange(page + 1)}
        >
          Next →
        </Button>
      </div>
    </div>
  );
}

export function GradWord({ children }) {
  return <span className="grad-text">{children}</span>;
}

export function AmberWord({ children }) {
  return <span className="amber-text">{children}</span>;
}

export function StatCard({ label, value, tone = 'teal' }) {
  return (
    <div className="glass rounded-2xl px-5 py-4">
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted)]">{label}</div>
      <div className={`mt-1 font-display text-2xl ${tone === 'amber' ? 'amber-text' : 'grad-text'}`}>
        {value}
      </div>
    </div>
  );
}
