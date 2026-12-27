import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatPrice } from '../lib/format';
import { ImageWithFallback } from './ui';

/**
 * Centered 3D fanned card deck inspired by editorial product showcases:
 *  - Hero card centered in front with mathematically concentric nested border radii
 *    (outer 24px = inner 12px + padding 12px).
 *  - 2-3 layered 3D cards slide out from behind on left & right when scrolled into view.
 *  - Clicking a side card or prev/next arrows glides it smoothly to the front in 3D.
 *  - Gracefully shows styled ambient backing cards when fewer than 5 listings exist.
 */
export default function FreshFindsDeck3D({ listings = [], loading = false }) {
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const stageRef = useRef(null);

  const count = listings.length;

  useEffect(() => {
    if (active >= count && count > 0) setActive(0);
  }, [count, active]);

  // Slide the 2-3 fanned cards out from behind the hero card as it enters the viewport
  useEffect(() => {
    if (loading || count === 0) return;
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRevealed(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [loading, count]);

  // Gentle auto-cycle when there are multiple real listings and user isn't hovering
  useEffect(() => {
    if (count < 2 || hovered) return;
    const id = setInterval(() => {
      setActive((i) => (i + 1) % count);
    }, 5200);
    return () => clearInterval(id);
  }, [count, hovered]);

  if (loading) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center py-8" aria-hidden="true">
        <div className="leafora-frost w-full max-w-[340px] rounded-[24px] p-3">
          <div className="skeleton aspect-[4/3.6] w-full rounded-[12px]" />
          <div className="space-y-2.5 px-1 pt-4 pb-1">
            <div className="skeleton h-5 w-2/3 rounded-[6px]" />
            <div className="skeleton h-3.5 w-1/2 rounded-[6px]" />
            <div className="skeleton mt-3 h-11 w-full rounded-[12px]" />
          </div>
        </div>
      </div>
    );
  }

  if (count === 0) {
    return (
      <div className="mx-auto max-w-md rounded-[24px] border border-[var(--color-border)] bg-[var(--color-card)] px-6 py-12 text-center">
        <p className="font-display text-2xl text-[var(--color-fg)]">New finds arriving soon.</p>
        <p className="mt-2 text-sm text-[var(--color-muted)]">List an item to take center stage here.</p>
        <Link
          to="/sell"
          className="btn-grad mt-6 inline-flex rounded-[12px] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em]"
        >
          Post first listing
        </Link>
      </div>
    );
  }

  const go = (dir) => setActive((i) => (i + dir + count) % count);

  // Subtle decorative back-fan colors matching active palette (used when < 3 real listings exist)
  const phantomCards = [
    { key: 'p-left-1', offset: -1, gradient: 'linear-gradient(145deg, #582D3B 0%, #8C2344 100%)' },
    { key: 'p-right-1', offset: 1, gradient: 'linear-gradient(145deg, #0D5C63 0%, #3BB8A1 100%)' },
    { key: 'p-left-2', offset: -2, gradient: 'linear-gradient(145deg, #1E3F39 0%, #2D6A5F 100%)' },
    { key: 'p-right-2', offset: 2, gradient: 'linear-gradient(145deg, #3D1422 0%, #AD7078 100%)' },
  ];

  // Compute circular signed offset relative to active index
  const getOffset = (idx) => {
    let diff = idx - active;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    return diff;
  };

  const fanTransform = (offset) => {
    if (offset === 0) {
      return {
        transform: 'perspective(1200px) translate3d(-50%, 0, 0) rotateZ(0deg) rotateY(0deg) scale(1)',
        opacity: 1,
        zIndex: 30,
      };
    }
    // Stacked directly behind the hero card until revealed on scroll
    if (!revealed) {
      const depth = Math.min(Math.abs(offset), 2);
      return {
        transform: `perspective(1200px) translate3d(-50%, ${depth * 6}px, 0) rotateZ(0deg) rotateY(0deg) scale(${1 - depth * 0.05})`,
        opacity: 0.45,
        zIndex: 30 - depth * 10,
      };
    }
    if (offset === -1) {
      return {
        transform: 'perspective(1200px) translate3d(calc(-50% - clamp(52px, 14vw, 155px)), 6px, 0) rotateZ(-8deg) rotateY(14deg) scale(0.9)',
        opacity: 0.92,
        zIndex: 20,
      };
    }
    if (offset === 1) {
      return {
        transform: 'perspective(1200px) translate3d(calc(-50% + clamp(52px, 14vw, 155px)), 6px, 0) rotateZ(8deg) rotateY(-14deg) scale(0.9)',
        opacity: 0.92,
        zIndex: 20,
      };
    }
    if (offset === -2) {
      return {
        transform: 'perspective(1200px) translate3d(calc(-50% - clamp(86px, 24vw, 265px)), 18px, 0) rotateZ(-15deg) rotateY(20deg) scale(0.83)',
        opacity: 0.72,
        zIndex: 10,
      };
    }
    if (offset === 2) {
      return {
        transform: 'perspective(1200px) translate3d(calc(-50% + clamp(86px, 24vw, 265px)), 18px, 0) rotateZ(15deg) rotateY(-20deg) scale(0.83)',
        opacity: 0.72,
        zIndex: 10,
      };
    }
    return {
      transform: 'perspective(1200px) translate3d(-50%, 30px, 0) scale(0.75)',
      opacity: 0,
      zIndex: 0,
    };
  };

  return (
    <div
      ref={stageRef}
      className="relative mx-auto max-w-5xl overflow-x-clip px-2 py-4 sm:py-8"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* 2D Stacking Context with per-card 3D perspective prevents rotated back cards from intersecting the hero card */}
      <div className="relative isolate mx-auto h-[490px] w-full max-w-[900px] sm:h-[530px]">
        {/* Decorative fanned backing cards when fewer than 5 real listings exist (keeps iconic 3D deck look!) */}
        {count < 5 &&
          phantomCards
            .filter((p) => {
              if (count === 1) return true;
              if (count === 2) return Math.abs(p.offset) === 2 || p.offset === -1;
              return Math.abs(p.offset) === 2;
            })
            .map((p) => {
              const st = fanTransform(p.offset);
              const delay = Math.abs(p.offset) === 1 ? '60ms' : '160ms';
              return (
                <div
                  key={p.key}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-2 h-[428px] w-[min(78vw,285px)] rounded-[24px] border border-white/18 p-3 shadow-2xl sm:h-[466px] sm:w-[332px]"
                  style={{
                    ...st,
                    background: p.gradient,
                    transition: `transform 0.72s cubic-bezier(0.22, 1, 0.36, 1) ${revealed ? delay : '0ms'}, opacity 0.5s ease ${revealed ? delay : '0ms'}`,
                    opacity: revealed ? Math.min(st.opacity, 0.85) : 0.45,
                  }}
                >
                  <div className="h-full w-full rounded-[12px] border border-white/12 bg-black/15" />
                </div>
              );
            })}

        {/* Real Listing Cards */}
        {listings.map((item, idx) => {
          const offset = getOffset(idx);
          const isFront = offset === 0;
          const st = fanTransform(offset);

          return (
            <div
              key={item.id}
              onClick={!isFront && Math.abs(offset) <= 2 ? () => setActive(idx) : undefined}
              className={`leafora-frost absolute left-1/2 top-2 w-[min(80vw,300px)] rounded-[24px] p-3 sm:w-[348px] ${
                isFront
                  ? 'cursor-default shadow-[0_28px_70px_-18px_rgba(0,0,0,0.5)]'
                  : 'cursor-pointer hover:brightness-105'
              }`}
              style={{
                ...st,
                background: isFront ? 'color-mix(in srgb, var(--color-card) 86%, transparent)' : undefined,
                transition: `transform 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${
                  revealed && !isFront ? (Math.abs(offset) === 1 ? '60ms' : '160ms') : '0ms'
                }, opacity 0.45s ease, box-shadow 0.45s ease`,
                willChange: 'transform, opacity',
              }}
            >
              {/* Concentric inner media frame: 24px outer - 12px padding = 12px inner radius */}
              <div className="relative aspect-[4/3.6] w-full overflow-hidden rounded-[12px] bg-[var(--color-surface-mint)]">
                <ImageWithFallback
                  src={item.image_thumb_url || item.image_url}
                  alt={item.title}
                  eager={isFront}
                  imgClassName={`transition-transform duration-500 ${isFront ? 'hover:scale-[1.04]' : ''}`}
                />

                {/* Top-right floating micro icons (matches Oud Noir showcase) */}
                {isFront && (
                  <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
                    <Link
                      to={`/listing/${item.id}`}
                      aria-label="Open listing"
                      className="grid h-8 w-8 place-items-center rounded-full border border-white/30 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/55"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </Link>
                  </div>
                )}
              </div>

              {/* Crisp editorial title + price row */}
              <div className="px-1 pt-3.5 pb-1">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="truncate font-display text-2xl font-semibold leading-tight text-[var(--color-fg)]">
                    {item.title}
                  </h3>
                  <span className="shrink-0 font-mono text-base font-semibold text-[var(--color-fg)]">
                    {formatPrice(item.price)}
                  </span>
                </div>

                <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
                  {[item.category, item.location].filter(Boolean).join(' · ') || 'Local marketplace find'}
                </p>

                {/* Concentric info pills row (matches Oud Noir variant chips) */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {item.category && (
                    <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)]/80 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-[var(--color-fg)]">
                      {item.category}
                    </span>
                  )}
                  <span className="rounded-full border border-transparent bg-[var(--color-btn-bg)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-btn-fg)]">
                    Negotiable
                  </span>
                  <span className="rounded-full border border-[var(--color-border)] bg-transparent px-2.5 py-0.5 text-[10px] font-medium text-[var(--color-muted)]">
                    Local
                  </span>
                </div>

                {/* Concentric primary CTA matching outer 24px - 12px pad = 12px radius */}
                <Link
                  to={`/listing/${item.id}`}
                  tabIndex={isFront ? 0 : -1}
                  className="btn-grad mt-4 flex w-full items-center justify-center gap-2 rounded-[12px] py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                >
                  <span>View &amp; negotiate</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Prev / Dots / Next controls when multiple listings exist */}
      {count > 1 && (
        <div className="mt-2 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous listing"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/90 text-[var(--color-fg)] backdrop-blur transition hover:border-[var(--color-fg)]"
          >
            ←
          </button>
          <div className="flex items-center gap-1.5">
            {listings.map((l, i) => (
              <button
                key={l.id}
                type="button"
                aria-label={`Show ${l.title}`}
                onClick={() => setActive(i)}
                className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                  i === active
                    ? 'w-6 bg-[var(--color-fg)]'
                    : 'w-1.5 bg-[var(--color-muted)]/45 hover:bg-[var(--color-muted)]'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next listing"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/90 text-[var(--color-fg)] backdrop-blur transition hover:border-[var(--color-fg)]"
          >
            →
          </button>
        </div>
      )}
    </div>
  );
}
