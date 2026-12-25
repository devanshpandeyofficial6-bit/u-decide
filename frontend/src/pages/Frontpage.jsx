import { useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GradWord, Badge, Button } from '../components/ui';
import { BrandWordmark } from '../components/BrandMark';
import TiltCard from '../components/TiltCard';
import ThemeToggle from '../components/ThemeToggle';
import LogoStage3D from '../components/LogoStage3D';

const MARQUEE_ITEMS = [
  'Buy directly from owners',
  'Sell in seconds',
  'Private 1-on-1 price offers',
  'Protected checkout',
  'Crisp photo uploads',
  'Real local deals',
];

function FloatingDealCard({ className = '', tone = 'teal', tag, title, price, original, delay = '0s', pxFactor = 0, pyFactor = 0, isDark = false }) {
  const isAmber = tone === 'amber';
  const bg = isDark
    ? (isAmber ? 'rgba(232, 154, 45, 0.18)' : 'rgba(59, 184, 161, 0.18)')
    : (isAmber ? '#FDF2E1' : '#E1EFF0');
  const fg = isDark
    ? (isAmber ? '#F3B353' : '#53CBB5')
    : (isAmber ? '#9C5604' : '#0D5C63');

  return (
    <div
      className={`pointer-events-none absolute w-44 sm:w-52 ${className}`}
      style={{
        transform: `translate3d(calc(var(--mx, 0) * ${pxFactor}px), calc(var(--my, 0) * ${pyFactor}px), 45px)`,
        transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'transform',
      }}
    >
      <div
        className="animate-floaty glass rounded-2xl p-3.5 sm:p-4 shadow-xl"
        style={{ animationDelay: delay }}
      >
        <div
          className="flex h-16 w-full items-center justify-between rounded-xl px-3.5 sm:h-20"
          style={{
            backgroundColor: bg,
            transition: 'background-color 0.24s ease-out',
          }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-[0.14em]"
            style={{ color: fg, transition: 'color 0.24s ease-out' }}
          >
            {tag}
          </span>
          <span
            className="h-2.5 w-2.5 rounded-full animate-pulse-dot"
            style={{ backgroundColor: fg, transition: 'background-color 0.24s ease-out' }}
          />
        </div>
        <p className="mt-3 truncate text-xs font-bold text-[var(--color-fg)] sm:text-sm">{title}</p>
        <div className="mt-1 flex items-baseline gap-2">
          <span
            className="font-mono text-sm font-bold sm:text-base"
            style={{ color: fg, transition: 'color 0.24s ease-out' }}
          >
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
    desc: 'Send private offers right inside chat. Accepted prices apply automatically at checkout, just for you.',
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
  const { isLoggedIn, mode, activeTheme, isDark, setPreviewTheme } = useAuth();
  const navigate = useNavigate();
  const heroRef = useRef(null);
  const rafRef = useRef(null);
  const isSeller = activeTheme === 'seller';

  const ctaLabel = isLoggedIn ? (mode ? 'Enter marketplace' : 'Choose your mode') : 'Get started free';
  const ctaTo = isLoggedIn ? (mode ? '/browse' : '/choose-role') : '/login';

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  // Zero-render GPU parallax: updates CSS vars directly via rAF instead of setState
  const onHeroMove = (e) => {
    const el = heroRef.current;
    if (!el) return;
    const x = e.clientX;
    const y = e.clientY;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const mx = ((x - rect.left) / rect.width - 0.5) * 2;
      const my = ((y - rect.top) / rect.height - 0.5) * 2;
      el.style.setProperty('--mx', mx.toFixed(3));
      el.style.setProperty('--my', my.toFixed(3));
    });
  };

  return (
    <div ref={heroRef} className="relative overflow-x-hidden" onMouseMove={onHeroMove}>
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="relative mx-auto flex min-h-[92dvh] max-w-7xl flex-col px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:px-8">
        {/* Minimal brand bar — stays cleanly on 1 line down to 320px */}
        <header className="flex items-center justify-between gap-2 py-4 sm:gap-4 sm:py-7">
          <Link to="/" className="flex shrink-0 items-center group">
            <div className="transition-transform duration-200 group-hover:scale-[1.03]">
              <BrandWordmark height={44} className="!h-7 min-[380px]:!h-8 sm:!h-11" />
            </div>
          </Link>

          <nav className="flex shrink-0 items-center gap-2 sm:gap-4">
            {/* Live Buyer / Seller sliding pill switcher */}
            <div
              className="relative hidden sm:grid grid-cols-2 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/85 p-1 shadow-xs backdrop-blur"
              role="group"
              aria-label="Preview role theme"
            >
              <span
                aria-hidden="true"
                className="role-switch-thumb pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full shadow-sm"
                style={{
                  transform: isSeller ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)',
                  backgroundColor: isSeller ? '#E89A2D' : '#0D5C63',
                  transition: 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.24s ease-out',
                }}
              />
              <button
                type="button"
                onClick={() => setPreviewTheme('buyer')}
                className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors duration-300 ${
                  !isSeller ? 'text-white' : 'text-[var(--color-muted)] hover:text-[#3BB8A1]'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme('seller')}
                className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors duration-300 ${
                  isSeller ? 'text-[#082E32]' : 'text-[var(--color-muted)] hover:text-[#E89A2D]'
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
        <div className="grid flex-1 items-center gap-12 py-6 lg:grid-cols-[0.92fr_1.08fr] lg:py-10">
          {/* Left / top centerpiece: 3D animated logo reveal + mouse-parallax floating deal cards */}
          <div className="perspective-1200 relative flex min-h-[250px] flex-col items-center justify-center sm:min-h-[380px] lg:min-h-[450px]">
            {/* Ambient subtle orbital rings behind the 3D logo stage */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center preserve-3d">
              <div className="animate-orbit absolute h-[320px] w-[320px] rounded-full border border-dashed border-[var(--color-accent)]/28 sm:h-[420px] sm:w-[420px]" />
              <div
                className="animate-orbit-rev absolute h-[250px] w-[250px] rounded-full border sm:h-[330px] sm:w-[330px]"
                style={{ borderColor: isSeller ? 'rgba(59, 184, 161, 0.30)' : 'rgba(232, 154, 45, 0.30)' }}
              />
            </div>

            <div className="relative z-10 w-full flex justify-center">
              <LogoStage3D />
            </div>

            <FloatingDealCard
              className="left-0 -top-2 hidden -rotate-3 sm:block sm:left-0"
              tone={isSeller ? 'amber' : 'teal'}
              isDark={isDark}
              tag="Electronics"
              title="Sony WH-1000XM4"
              price="₹11,500"
              original="₹14,000"
              delay="0s"
              pxFactor={-14}
              pyFactor={-10}
            />

            <FloatingDealCard
              className="right-0 -bottom-2 hidden rotate-3 sm:block sm:right-0"
              tone={isSeller ? 'teal' : 'amber'}
              isDark={isDark}
              tag="Deal Accepted"
              title="Teak Study Desk"
              price="₹5,200"
              original="₹6,500"
              delay="1.8s"
              pxFactor={16}
              pyFactor={12}
            />
          </div>

          <div className="fade-up max-w-2xl">
            <Badge tone={isSeller ? 'amber' : 'teal'} className="mb-5 px-3.5 py-1.5 text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] animate-pulse-dot" />
              {isSeller ? 'Seller Mode' : 'Buyer Mode'}
            </Badge>

            <h1 className="font-display text-[2rem] min-[380px]:text-4xl leading-[1.08] tracking-tight text-[var(--color-fg)] sm:text-6xl lg:text-[4.3rem]">
              Buy smart. Sell fast.{' '}
              <span className="hero-grad-text block">U-decide the price.</span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--color-muted)] sm:text-lg">
              A calm, modern marketplace where{' '}
              <span className="font-semibold grad-text">buyers</span> and{' '}
              <span className="font-semibold alt-grad-text">sellers</span> connect directly.
              Chat, negotiate, and close fair deals with real people.
            </p>

            {/* Mobile theme switcher */}
            <div className="mt-6 inline-flex sm:hidden items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/90 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setPreviewTheme('buyer')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                  !isSeller ? 'bg-[#0D5C63] text-white' : 'text-[var(--color-muted)]'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme('seller')}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                  isSeller ? 'bg-[#E89A2D] text-[#082E32]' : 'text-[var(--color-muted)]'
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
                <div className="font-display text-xl alt-grad-text sm:text-2xl">Local</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Pickup or ship</div>
              </div>
              <div>
                <div className="font-display text-xl grad-text sm:text-2xl">Fair</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Agreed prices</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Motion-graphic ticker strip ───────────────────────── */}
      <div className="overflow-hidden border-y border-[var(--color-border)] bg-[var(--color-card)]/70 py-3.5 backdrop-blur">
        <div className="animate-marquee flex items-center gap-10">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((label, i) => (
            <span key={`${label}-${i}`} className="inline-flex items-center gap-3 whitespace-nowrap text-xs font-bold uppercase tracking-[0.18em] text-[var(--color-muted)]">
              <span
                className="h-2 w-2 rounded-full transition-colors duration-500"
                style={{
                  backgroundColor: (i % 2 === 0) !== isSeller ? '#0D5C63' : '#E89A2D',
                }}
              />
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
            One account, <span className="grad-text">buy</span> or{' '}
            <span className="alt-grad-text">sell</span> anytime
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[var(--color-muted)]">
            Switch between Buyer and Seller modes whenever you want. The whole workspace adapts around you.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {FEATURES.map((f, i) => {
            const useAlt = (i === 1);
            const useAmberBox = useAlt ? !isSeller : isSeller;
            return (
              <TiltCard key={f.title} maxTilt={7} className="rounded-3xl">
                <div className="glass h-full rounded-3xl p-7">
                  <div
                    className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl font-display text-base font-bold transition-colors duration-500"
                    style={{
                      backgroundColor: isDark
                        ? (useAmberBox ? 'rgba(232, 154, 45, 0.18)' : 'rgba(59, 184, 161, 0.18)')
                        : (useAmberBox ? '#FDF2E1' : '#E1EFF0'),
                      color: isDark
                        ? (useAmberBox ? '#F3B353' : '#53CBB5')
                        : (useAmberBox ? '#9C5604' : '#0D5C63'),
                    }}
                  >
                    {f.num}
                  </div>
                  <h3 className="font-display text-xl text-[var(--color-fg)]">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{f.desc}</p>
                </div>
              </TiltCard>
            );
          })}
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
            <Button size="lg" variant={isSeller ? 'outline' : 'amber'} onClick={() => { setPreviewTheme('seller'); navigate('/login'); }}>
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
