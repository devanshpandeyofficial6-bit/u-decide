import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import { ImageWithFallback } from '../components/ui';
import ThemeToggle from '../components/ThemeToggle';
import LogoStage3D from '../components/LogoStage3D';

const CATEGORY_BAND = [
  {
    key: 'electronics',
    title: 'Electronics',
    sub: 'Cameras, audio & laptops',
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="12" rx="2" />
        <path d="M2 19h20" />
      </svg>
    ),
  },
  {
    key: 'furniture',
    title: 'Furniture',
    sub: 'Desks, lamps & decor',
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 12v6M20 12v6M4 15h16" />
        <path d="M6 12V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" />
      </svg>
    ),
  },
  {
    key: 'fashion',
    title: 'Fashion',
    sub: 'Apparel & accessories',
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 7l3-3h6l3 3-2 4-2-1v10H10V10l-2 1-2-4z" />
      </svg>
    ),
  },
  {
    key: 'books',
    title: 'Books & Study',
    sub: 'Editions & notes',
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
        <path d="M4 18.5V5.5" />
      </svg>
    ),
  },
];

const CIRCLE_CATEGORIES = [
  { key: 'electronics', label: 'Electronics' },
  { key: 'fashion', label: 'Fashion' },
  { key: 'furniture', label: 'Furniture' },
  { key: 'books', label: 'Books' },
  { key: 'sports', label: 'Sports' },
  { key: 'vehicles', label: 'Vehicles' },
];

const TRUST_ITEMS = [
  {
    title: 'Direct Offers',
    desc: 'Negotiate 1-on-1 right inside chat.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    title: 'Local Pickup',
    desc: 'Inspect in person or arrange delivery.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    title: 'Verified Prices',
    desc: 'Signed offers lock in agreed totals.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'Atomic Checkout',
    desc: 'Pay multiple sellers in one step.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="11" width="18" height="10" rx="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    ),
  },
];

export default function Frontpage() {
  const { isLoggedIn, mode, activeTheme, setPreviewTheme } = useAuth();
  const navigate = useNavigate();
  const isSeller = activeTheme === 'seller';
  const [recentListings, setRecentListings] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const ctaLabel = isLoggedIn ? (mode ? 'Enter catalog' : 'Choose your mode') : 'Explore catalog';
  const ctaTo = isLoggedIn ? (mode ? '/browse' : '/choose-role') : '/browse';

  useEffect(() => {
    let cancelled = false;
    setLoadingRecent(true);
    apiFetch(`${API.listings}?page=1&limit=5`)
      .then((d) => {
        if (!cancelled) setRecentListings(d?.listings || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRecent(false);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="relative overflow-x-hidden">
      {/* ── Announcement Strip ────────────────────────────────────── */}
      <div className="bg-[var(--color-announcement)] px-4 py-1.5 text-center text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--color-announcement-fg)]">
        <span className="hidden sm:inline">Direct buyer &amp; seller bargaining  ·  Zero-gas signed offers  ·  Safe settlement</span>
        <span className="sm:hidden">Direct deals  ·  Zero-gas offers</span>
      </div>

      {/* ── Minimal Editorial Top Bar ────────────────────────────── */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-bg)]/94 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <nav className="hidden md:flex items-center gap-6 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--color-muted)]">
            <Link to="/browse" className="transition hover:text-[var(--color-fg)]">Catalog</Link>
            <Link to={isLoggedIn ? '/sell' : '/login'} className="transition hover:text-[var(--color-fg)]">Sell</Link>
            <a href="#how-it-works" className="transition hover:text-[var(--color-fg)]">How it works</a>
          </nav>

          <Link to="/" className="font-display text-xl sm:text-2xl font-medium tracking-[0.14em] text-[var(--color-fg)] md:hidden">
            U·DECIDE
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Compact Buyer / Seller switcher */}
            <div
              className="inline-flex items-center rounded-[4px] border border-[var(--color-border)] bg-[var(--color-card)] p-0.5"
              role="group"
              aria-label="Preview role theme"
            >
              <button
                type="button"
                onClick={() => setPreviewTheme('buyer')}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  !isSeller ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme('seller')}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  isSeller ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Seller
              </button>
            </div>

            <ThemeToggle />

            <Link
              to={isLoggedIn ? '/browse' : '/login'}
              className="hidden sm:inline-flex btn-grad rounded-[4px] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em]"
            >
              {isLoggedIn ? 'Open app' : 'Sign in'}
            </Link>
          </div>
        </div>
      </header>

      {/* ── Monumental Editorial Hero (NORA architecture + motion choreography) ── */}
      <section className="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8 sm:pb-16 lg:px-8">
        <div
          aria-hidden="true"
          className="hero-wordmark-enter font-display select-none text-center text-[clamp(3.6rem,15.5vw,13.2rem)] font-medium leading-[0.86] text-[var(--color-fg)]"
        >
          U·DECIDE
        </div>

        <div className="editorial-line-draw mt-5 h-px w-full bg-[var(--color-border)]" />

        <div className="mt-8 grid items-center gap-10 lg:mt-10 lg:grid-cols-[0.88fr_1.12fr] lg:gap-14">
          <div className="editorial-stagger max-w-md" style={{ animationDelay: '0.16s' }}>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--color-muted)]">
              {isSeller ? 'Seller Studio' : 'Buyer Marketplace'}
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-5xl font-medium leading-[1.08] tracking-tight text-[var(--color-fg)]">
              Fair value in every conversation.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--color-muted)] sm:text-[15px]">
              A calm, curated marketplace where{' '}
              <span className="font-medium grad-text">buyers</span> and{' '}
              <span className="font-medium alt-grad-text">sellers</span> connect directly.
              Negotiate private offers and close verified local deals without the noise.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(ctaTo)}
                className="btn-grad cursor-pointer rounded-[4px] px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.18em]"
              >
                {ctaLabel}
              </button>
              <Link
                to="/login"
                className="border border-[var(--color-fg)]/25 rounded-[4px] px-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-fg)] transition hover:border-[var(--color-fg)]"
              >
                {isLoggedIn ? 'Switch mode' : 'Create account'}
              </Link>
            </div>
          </div>

          {/* 3D Animated Logo Stage with subtle editorial float */}
          <div className="editorial-stagger editorial-float flex justify-center lg:justify-end" style={{ animationDelay: '0.28s' }}>
            <LogoStage3D />
          </div>
        </div>
      </section>

      {/* ── Calm Luxury Micro-Caps Marquee ───────────────────────── */}
      <div className="overflow-hidden border-y border-[var(--color-border)] bg-[var(--color-card)] py-2.5">
        <div className="animate-marquee flex items-center gap-10 text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--color-muted)]">
          {[...Array(2)].flatMap((_, dup) =>
            ['Direct buyer-seller chat', 'Zero-gas signed offers', 'Atomic multi-item checkout', 'Verified local pickup', 'Curated daily finds'].map((phrase) => (
              <span key={`${dup}-${phrase}`} className="flex shrink-0 items-center gap-10">
                <span>{phrase}</span>
                <span className="h-1 w-1 rounded-full bg-[var(--color-accent)]" />
              </span>
            ))
          )}
        </div>
      </div>

      {/* ── Full-Width Contrast Category Band ─────────────────────── */}
      <section className="bg-[var(--color-band)] text-[var(--color-band-fg)] transition-colors duration-300">
        <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-current/10 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {CATEGORY_BAND.map((cat) => (
            <Link
              key={cat.key}
              to={`/browse?category=${cat.key}`}
              className="group flex items-center gap-5 px-6 py-8 transition-colors hover:bg-current/[0.04]"
            >
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[10px] border border-current/15 bg-current/[0.05] transition group-hover:border-current/35">
                {cat.icon}
              </div>
              <div className="min-w-0">
                <div className="font-display text-xl font-medium tracking-wide">{cat.title}</div>
                <div className="mt-0.5 text-xs opacity-60">{cat.sub}</div>
                <div className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-80 transition group-hover:opacity-100 group-hover:gap-2.5">
                  Explore <span>→</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Circular Category Strip (VELVETIQUE) ─────────────────── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[0.06em] uppercase text-[var(--color-fg)]">
            Shop by Category
          </h2>
        </div>
        <div className="no-scrollbar flex justify-start gap-5 overflow-x-auto pb-2 sm:justify-center sm:gap-8">
          {CIRCLE_CATEGORIES.map((c) => (
            <Link
              key={c.key}
              to={`/browse?category=${c.key}`}
              className="group flex shrink-0 flex-col items-center gap-2.5"
            >
              <span className="grid h-20 w-20 sm:h-24 sm:w-24 place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)] font-display text-2xl font-medium text-[var(--color-fg)]/80 transition group-hover:border-[var(--color-accent)] group-hover:scale-[1.04]">
                {c.label[0]}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-muted)] transition group-hover:text-[var(--color-fg)]">
                {c.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── 50/50 Editorial Split Showcase (VELVETIQUE dusty rose / forest promo panel) ── */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid overflow-hidden rounded-[20px] border border-[var(--color-border)] lg:grid-cols-2">
          <div className="flex flex-col justify-center bg-[var(--color-promo-bg)] p-8 text-[var(--color-promo-fg)] transition-colors duration-300 sm:p-12 lg:p-14">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] opacity-80">
              How Bargaining Works
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-5xl font-medium leading-[1.06]">
              Agreed in chat. Locked on arrival.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed opacity-85">
              No awkward back-and-forth or broken promises. Once a seller accepts your offer, they confirm it with one free tap so your exact price is guaranteed at checkout.
            </p>
            <div className="mt-8">
              <Link
                to={isLoggedIn ? '/sell' : '/login'}
                className="inline-flex rounded-[4px] bg-[var(--color-promo-fg)] px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-promo-bg)] transition hover:opacity-90"
              >
                {isSeller ? 'Post a listing' : 'Start bargaining'}
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-4 bg-[var(--color-card)] p-8 sm:p-12">
            {[
              { step: '01', title: 'Start a private chat', desc: 'Ask about condition, pickup spots, or propose your own price.' },
              { step: '02', title: 'Lock the agreed offer', desc: 'Seller accepts and confirms off-chain with zero fees.' },
              { step: '03', title: 'Settle in one step', desc: 'Pay one or multiple sellers together with live verified receipts.' },
            ].map((item) => (
              <div key={item.step} className="flex gap-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface-mint)]/55 p-5 transition hover:border-[var(--color-accent)]/40">
                <span className="font-mono text-xs text-[var(--color-muted)]">{item.step}</span>
                <div>
                  <h3 className="font-display text-xl font-medium text-[var(--color-fg)]">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Fresh Finds Grid (Concentric Nested Border Radii + Skeleton) ── */}
      <section className="mx-auto max-w-7xl px-4 pt-14 pb-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl sm:text-3xl font-medium uppercase tracking-[0.06em] text-[var(--color-fg)]">
            Fresh Finds
          </h2>
          <Link
            to="/browse"
            className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-fg)] underline decoration-[var(--color-border)] underline-offset-[5px] transition hover:decoration-[var(--color-fg)]"
          >
            View all
          </Link>
        </div>

        {loadingRecent ? (
          <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="editorial-card" aria-hidden="true">
                <div className="skeleton editorial-card-media aspect-[4/5] w-full" />
                <div className="space-y-2 px-1 pt-3 pb-1">
                  <div className="skeleton h-3.5 w-3/4 rounded-[4px]" />
                  <div className="skeleton h-3 w-1/3 rounded-[4px]" />
                </div>
              </div>
            ))}
          </div>
        ) : recentListings.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--color-border)] bg-[var(--color-card)] px-6 py-12 text-center">
            <p className="font-display text-2xl text-[var(--color-fg)]">New finds arriving soon.</p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">List an item to appear right here on the showcase.</p>
            <Link to="/sell" className="btn-grad mt-6 inline-flex rounded-[4px] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em]">
              Post first listing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {recentListings.map((l) => (
              <Link key={l.id} to={`/listing/${l.id}`} className="editorial-card group flex flex-col">
                <div className="editorial-card-media relative aspect-[4/5] w-full bg-[var(--color-surface-mint)]">
                  <ImageWithFallback
                    src={l.image_thumb_url || l.image_url}
                    alt={l.title}
                    imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>
                <div className="px-1 pt-3 pb-1">
                  <h3 className="truncate text-sm font-medium text-[var(--color-fg)]">{l.title}</h3>
                  <div className="mt-1 font-mono text-xs font-medium text-[var(--color-muted)]">
                    {formatPrice(l.price)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ── 4-Column Editorial Trust Strip (VELVETIQUE placement right above footer) ── */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--color-border)] pt-10 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_ITEMS.map((t) => (
            <div key={t.title} className="flex items-start gap-3.5">
              <span className="mt-0.5 shrink-0 text-[var(--color-accent)]">{t.icon}</span>
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-fg)]">{t.title}</h3>
                <p className="mt-1 text-xs text-[var(--color-muted)]">{t.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
