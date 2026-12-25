import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GradWord, Badge, Button } from '../components/ui';
import BrandMark from '../components/BrandMark';
import TiltCard from '../components/TiltCard';
import ThemeToggle from '../components/ThemeToggle';

const MARQUEE_ITEMS = [
  'Buy directly from owners',
  'Sell in seconds',
  'Private 1-on-1 price offers',
  'Protected checkout',
  'Crisp photo uploads',
  'Real local deals',
];

function FloatingDealCard({ className = '', tone = 'teal', tag, title, price, original, delay = '0s', parallaxX = 0, parallaxY = 0 }) {
  const isAmber = tone === 'amber';
  const bg = isAmber ? '#FEF3C7' : '#CCFBF1';
  const fg = isAmber ? '#B45309' : '#0F766E';

  return (
    <div
      className={`pointer-events-none absolute w-44 sm:w-52 ${className}`}
      style={{
        transform: `translate3d(${parallaxX}px, ${parallaxY}px, 45px)`,
        transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div
        className="animate-floaty glass rounded-2xl p-3.5 sm:p-4 shadow-xl"
        style={{ animationDelay: delay }}
      >
        <div
          className="flex h-16 w-full items-center justify-between rounded-xl px-3.5 sm:h-20"
          style={{ backgroundColor: bg }}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: fg }}>
            {tag}
          </span>
          <span className="h-2.5 w-2.5 rounded-full animate-pulse-dot" style={{ backgroundColor: fg }} />
        </div>
        <p className="mt-3 truncate text-xs font-bold text-[var(--color-fg)] sm:text-sm">{title}</p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-sm font-bold sm:text-base" style={{ color: fg }}>
            {price}
          </span>
          {original && (
            <span className="font-mono text-[11px] text-[var(--color-muted)]/65 line-through">
              {original}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    num: '01',
    title: 'Built for both sides',
    desc: 'U-decide effortlessly adapts between a focused shopping view and your personal selling space.',
    tone: 'teal',
  },
  {
    num: '02',
    title: 'Negotiate like a human',
    desc: 'Send private offers right inside chat. Accepted prices apply automatically at checkout — just for you.',
    tone: 'amber',
  },
  {
    num: '03',
    title: 'Safe & seamless checkout',
    desc: 'Your account, chats, and payments stay protected from first offer to final pickup or delivery.',
    tone: 'teal',
  },
];

export default function Frontpage() {
  const { isLoggedIn, mode, activeTheme, setPreviewTheme } = useAuth();
  const navigate = useNavigate();
  const [mouse, setMouse] = useState({ x: 0, y: 0 });

  const ctaLabel = isLoggedIn ? (mode ? 'Enter marketplace' : 'Choose your mode') : 'Get started free';
  const ctaTo = isLoggedIn ? (mode ? '/browse' : '/choose-role') : '/login';

  const onHeroMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMouse({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
    });
  };

  return (
    <div className="relative overflow-x-hidden" onMouseMove={onHeroMove}>
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="relative mx-auto flex min-h-[92vh] max-w-7xl flex-col px-5 sm:px-8">
        {/* Minimal brand bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 py-6 sm:py-8">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3">
              <BrandMark size={40} />
            </div>
            <div className="leading-none">
              <span className="block font-display text-xl tracking-tight grad-text">U-decide</span>
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--color-accent)]">
                {activeTheme === 'seller' ? 'Seller Studio' : 'Buyer Space'}
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-4">
            {/* Live Buyer (Teal) / Seller (Amber) Theme Switcher */}
            <div
              className="hidden sm:inline-flex items-center rounded-full border border-[var(--color-border)] bg-white/80 p-1 shadow-xs backdrop-blur"
              role="group"
              aria-label="Preview role theme"
            >
              <button
                type="button"
                onClick={() => setPreviewTheme('buyer')}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition-all duration-300 ${
                  activeTheme === 'buyer'
                    ? 'bg-[#0F766E] text-white shadow-sm'
                    : 'text-[var(--color-muted)] hover:text-[#0F766E]'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme('seller')}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition-all duration-300 ${
                  activeTheme === 'seller'
                    ? 'bg-[#D97706] text-white shadow-sm'
                    : 'text-[var(--color-muted)] hover:text-[#D97706]'
                }`}
              >
                Seller
              </button>
            </div>

            <Link
              to="/browse"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-muted)] transition hover:text-[var(--color-accent-deep)]"
            >
              Browse
            </Link>
            <ThemeToggle />
            <Button size="sm" onClick={() => navigate(ctaTo)}>
              {isLoggedIn ? 'Open app' : 'Sign in'}
            </Button>
          </nav>
        </header>

        {/* Split editorial hero with 3D orbital stage */}
        <div className="grid flex-1 items-center gap-12 py-6 lg:grid-cols-[1.08fr_0.92fr] lg:py-10">
          <div className="fade-up max-w-2xl">
            <Badge tone="teal" className="mb-5 px-3.5 py-1.5 text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] animate-pulse-dot" />
              {activeTheme === 'seller' ? 'Seller Mode' : 'Buyer Mode'}
            </Badge>

            <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-[var(--color-fg)] sm:text-6xl lg:text-[4.3rem]">
              Buy smart. Sell fast.{' '}
              <span className="hero-grad-text block">U-decide the price.</span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--color-muted)] sm:text-lg">
              A calm, modern marketplace where{' '}
              <span className="font-semibold teal-text">buyers</span> and{' '}
              <span className="font-semibold amber-text">sellers</span> connect directly.
              Chat, negotiate, and close fair deals with real people.
            </p>

            {/* Mobile theme switcher */}
            <div className="mt-6 inline-flex sm:hidden items-center rounded-full border border-[var(--color-border)] bg-white/85 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setPreviewTheme('buyer')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                  activeTheme === 'buyer' ? 'bg-[#0F766E] text-white' : 'text-[var(--color-muted)]'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme('seller')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                  activeTheme === 'seller' ? 'bg-[#D97706] text-white' : 'text-[var(--color-muted)]'
                }`}
              >
                Seller
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Button size="lg" onClick={() => navigate(ctaTo)}>
                {ctaLabel} →
              </Button>
              <Button size="lg" variant="outline" onClick={() => navigate('/browse')}>
                Explore listings
              </Button>
            </div>

            <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-[var(--color-border)] pt-6">
              <div>
                <div className="font-display text-xl grad-text sm:text-2xl">Direct</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Chat &amp; offers</div>
              </div>
              <div>
                <div className="font-display text-xl amber-text sm:text-2xl">Local</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Pickup or ship</div>
              </div>
              <div>
                <div className="font-display text-xl grad-text sm:text-2xl">Fair</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Agreed prices</div>
              </div>
            </div>
          </div>

          {/* Right centerpiece: 3D orbital stage + mouse-parallax floating cards */}
          <div className="perspective-1200 relative flex min-h-[380px] items-center justify-center sm:min-h-[450px]">
            {/* 3D Spinning Orbital Rings */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center preserve-3d">
              <div
                className="animate-orbit absolute h-[320px] w-[320px] rounded-full border-2 border-dashed border-[var(--color-accent)]/25 sm:h-[400px] sm:w-[400px]"
              >
                <span
                  className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full bg-[#0F766E] shadow-[0_0_16px_rgba(15,118,110,0.6)]"
                />
              </div>
              <div
                className="animate-orbit-rev absolute h-[250px] w-[250px] rounded-full border border-[var(--color-amber)]/30 sm:h-[310px] sm:w-[310px]"
              >
                <span
                  className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#F59E0B] shadow-[0_0_14px_rgba(245,158,11,0.65)]"
                />
              </div>
            </div>

            <FloatingDealCard
              className="left-0 top-4 -rotate-3 sm:left-2"
              tone="teal"
              tag="Electronics"
              title="Sony WH-1000XM4"
              price="₹11,500"
              original="₹14,000"
              delay="0s"
              parallaxX={mouse.x * -14}
              parallaxY={mouse.y * -10}
            />

            <FloatingDealCard
              className="right-0 bottom-6 rotate-3 sm:right-2"
              tone="amber"
              tag="Deal Accepted"
              title="Teak Study Desk"
              price="₹5,200"
              original="₹6,500"
              delay="1.8s"
              parallaxX={mouse.x * 16}
              parallaxY={mouse.y * 12}
            />

            {/* Interactive 3D tilt negotiation showcase */}
            <TiltCard maxTilt={10} scale={1.03} className="relative z-10 w-full max-w-[300px] rounded-3xl">
              <div className="glass rounded-3xl p-5 shadow-2xl">
                <div className="mb-3.5 flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                  <div className="flex items-center gap-2">
                    <BrandMark size={24} />
                    <span className="text-xs font-bold text-[var(--color-fg)]">Live Negotiation</span>
                  </div>
                  <Badge tone={activeTheme === 'seller' ? 'amber' : 'teal'}>Agreed</Badge>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="w-[85%] rounded-2xl rounded-bl-sm bg-[#CCFBF1]/80 px-3 py-2 font-medium text-[#0F2926]">
                    Can we do ₹11,500 with metro pickup?
                  </div>
                  <div className="ml-auto w-[82%] rounded-2xl rounded-br-sm border border-[#F59E0B]/40 bg-[#FEF3C7] px-3 py-2 font-bold text-[#9A4105]">
                    Seller accepted · ₹11,500
                  </div>
                  <div className="ml-auto w-[74%] rounded-2xl rounded-br-sm bg-[var(--color-accent)] px-3 py-2 font-semibold text-white transition-colors duration-500">
                    Deal locked just for you.
                  </div>
                </div>
              </div>
            </TiltCard>
          </div>
        </div>
      </section>

      {/* ── Motion-graphic ticker strip ───────────────────────── */}
      <div className="overflow-hidden border-y border-[var(--color-border)] bg-[var(--color-card)]/70 py-3.5 backdrop-blur">
        <div className="animate-marquee flex items-center gap-10">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((label, i) => (
            <span key={`${label}-${i}`} className="inline-flex items-center gap-3 whitespace-nowrap text-xs font-bold uppercase tracking-[0.18em] text-[var(--color-muted)]">
              <span className={`h-2 w-2 rounded-full ${i % 2 === 0 ? 'bg-[#0F766E]' : 'bg-[#D97706]'}`} />
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* ── How it works ─────────────────────────────────────── */}
      <section id="frontpage-features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-2xl text-center fade-up">
          <Badge tone={activeTheme === 'seller' ? 'amber' : 'teal'} className="mb-3">
            Designed around your role
          </Badge>
          <h2 className="font-display text-3xl sm:text-4xl text-[var(--color-fg)]">
            One account, <span className="teal-text">buy</span> or{' '}
            <span className="amber-text">sell</span> anytime
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[var(--color-muted)]">
            Switch between Buyer and Seller modes whenever you want — the whole workspace adapts around you.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {FEATURES.map((f) => (
            <TiltCard key={f.title} maxTilt={7} className="rounded-3xl">
              <div className="glass h-full rounded-3xl p-7">
                <div className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl font-display text-base font-bold ${
                  f.tone === 'amber'
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#CCFBF1] text-[#0F766E]'
                }`}>
                  {f.num}
                </div>
                <h3 className="font-display text-xl text-[var(--color-fg)]">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{f.desc}</p>
              </div>
            </TiltCard>
          ))}
        </div>

        {/* Bottom dual-tone CTA banner */}
        <div className="glass mt-16 flex flex-col items-center justify-between gap-6 rounded-3xl p-8 text-center sm:flex-row sm:p-12 sm:text-left" style={{ backgroundImage: 'linear-gradient(135deg, var(--color-surface-mint) 0%, var(--color-card) 55%, var(--color-mint-soft) 100%)' }}>
          <div>
            <h3 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
              Ready to make your first <GradWord>fair deal</GradWord>?
            </h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Browse live listings now or step into your Seller Studio in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 shrink-0">
            <Button size="lg" variant="amber" onClick={() => { setPreviewTheme('seller'); navigate('/login'); }}>
              Start selling
            </Button>
            <Button size="lg" onClick={() => { setPreviewTheme('buyer'); navigate('/browse'); }}>
              Browse deals →
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
