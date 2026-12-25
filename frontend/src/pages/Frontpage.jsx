import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GradWord, AmberWord, Badge, Button } from '../components/ui';
import logoMark from '../assets/logo-mark.png';

function FloatingListingCard({ className = '', tone = 'teal', tag, title, price, original, delay = '0s' }) {
  const toneStyles = {
    teal: { bg: '#E6F7F4', color: '#0F766E' },
    mint: { bg: '#CCFBF1', color: '#115E59' },
    amber: { bg: '#FEF3C7', color: '#B45309' },
  };
  const s = toneStyles[tone] || toneStyles.teal;

  return (
    <div
      className={`animate-floaty glass absolute w-44 rounded-2xl p-3.5 sm:w-52 sm:p-4 ${className}`}
      style={{ animationDelay: delay }}
    >
      <div
        className="flex h-16 w-full items-center justify-between rounded-xl px-3.5 sm:h-20"
        style={{ backgroundColor: s.bg }}
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: s.color }}>
          {tag}
        </span>
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
      </div>
      <p className="mt-3 truncate text-xs font-bold text-[var(--color-fg)] sm:text-sm">{title}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-sm font-semibold sm:text-base" style={{ color: s.color }}>
          {price}
        </span>
        {original && (
          <span className="font-mono text-[11px] text-[var(--color-muted)]/65 line-through">
            {original}
          </span>
        )}
      </div>
    </div>
  );
}

const FEATURES = [
  {
    num: '01',
    title: 'Curated local discovery',
    desc: 'Instant debounced search across categories, neighborhoods, and price ranges with smart sorting.',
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
    title: 'Protected checkout',
    desc: 'Idempotent payments via Stripe, pickup spot selection, and order tracking for both buyer and seller.',
    tone: 'mint',
  },
];

export default function Frontpage() {
  const { isLoggedIn, mode } = useAuth();
  const navigate = useNavigate();

  const ctaLabel = isLoggedIn ? (mode ? 'Enter marketplace' : 'Choose your mode') : 'Get started free';
  const ctaTo = isLoggedIn ? (mode ? '/browse' : '/choose-role') : '/login';

  return (
    <div className="relative overflow-x-hidden">
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="relative mx-auto flex min-h-[92vh] max-w-7xl flex-col px-5 sm:px-8">
        {/* Ambient teal / mint / amber wash */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-24 top-10 h-[32rem] w-[32rem] rounded-full bg-[#5EEAD4]/22 blur-[120px]" />
          <div className="absolute -right-24 top-24 h-[34rem] w-[34rem] rounded-full bg-[#0F766E]/10 blur-[130px]" />
          <div className="absolute bottom-10 left-1/3 h-[26rem] w-[26rem] rounded-full bg-[#F59E0B]/12 blur-[120px]" />
        </div>

        {/* Minimal brand bar */}
        <header className="flex items-center justify-between py-6 sm:py-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-mint)]/70 bg-white/90 p-1.5 shadow-sm">
              <img src={logoMark} alt="Mol-Bhaav" width="28" height="28" className="h-full w-full object-contain" />
            </div>
            <div className="leading-none">
              <span className="block font-display text-xl tracking-tight grad-text">Mol-Bhaav</span>
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--color-amber)]">
                Marketplace
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-5">
            <Link
              to="/browse"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-muted)] transition hover:text-[var(--color-accent-deep)]"
            >
              Browse
            </Link>
            <Button size="sm" onClick={() => navigate(ctaTo)}>
              {isLoggedIn ? 'Dashboard' : 'Sign in'}
            </Button>
          </nav>
        </header>

        {/* Split editorial hero */}
        <div className="grid flex-1 items-center gap-12 py-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-12">
          <div className="fade-up max-w-2xl">
            <Badge tone="teal" className="mb-5 px-3.5 py-1.5 text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-amber)]" />
              Where every price is a conversation
            </Badge>

            <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-[var(--color-fg)] sm:text-6xl lg:text-[4.25rem]">
              Buy smart. Sell fast.{' '}
              <span className="hero-grad-text block">Agree on your price.</span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--color-muted)] sm:text-lg">
              Mol-Bhaav brings the warmth of real bargaining to a calm, modern marketplace.
              Chat directly with owners, lock in a private deal, and check out safely.
            </p>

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
                <div className="font-display text-xl grad-text sm:text-2xl">Argon2id</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Protected auth</div>
              </div>
              <div>
                <div className="font-display text-xl amber-text sm:text-2xl">1-on-1</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Private offers</div>
              </div>
              <div>
                <div className="font-display text-xl grad-text sm:text-2xl">WebP</div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)]">Fast imagery</div>
              </div>
            </div>
          </div>

          {/* Right centerpiece: floating deals + live bargain preview */}
          <div className="relative flex min-h-[340px] items-center justify-center sm:min-h-[420px]">
            <div className="accent-ring h-72 w-72 sm:h-96 sm:w-96" />
            <div className="accent-ring h-56 w-56 sm:h-72 sm:w-72" />

            <FloatingListingCard
              className="left-0 top-6 -rotate-3 sm:left-4"
              tone="teal"
              tag="Electronics"
              title="Sony WH-1000XM4"
              price="₹11,500"
              original="₹14,000"
              delay="0s"
            />

            <FloatingListingCard
              className="right-0 bottom-8 rotate-3 sm:right-4"
              tone="amber"
              tag="Deal Accepted"
              title="Teak Study Desk"
              price="₹5,200"
              original="₹6,500"
              delay="1.8s"
            />

            {/* Mini interactive conversation card */}
            <div className="glass relative z-10 w-full max-w-[290px] rounded-3xl p-5 shadow-xl">
              <div className="mb-3 flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
                <span className="text-xs font-bold text-[var(--color-fg)]">Live Negotiation</span>
                <Badge tone="amber">Agreed</Badge>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="w-[85%] rounded-2xl rounded-bl-sm bg-[var(--color-surface-mint)] px-3 py-2 text-[var(--color-fg)]">
                  Can we do ₹11,500 with metro pickup?
                </div>
                <div className="ml-auto w-[80%] rounded-2xl rounded-br-sm border border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)] px-3 py-2 font-semibold text-[var(--color-amber-deep)]">
                  Offer accepted · ₹11,500
                </div>
                <div className="ml-auto w-[72%] rounded-2xl rounded-br-sm bg-[var(--color-accent)] px-3 py-2 font-medium text-white">
                  Deal! Locked just for you.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────── */}
      <section id="frontpage-features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge tone="amber" className="mb-3">Simple by design</Badge>
          <h2 className="font-display text-3xl sm:text-4xl text-[var(--color-fg)]">
            One account, <GradWord>buy or</GradWord> <AmberWord>sell</AmberWord>
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[var(--color-muted)]">
            Switch between Buying and Selling modes anytime — Mol-Bhaav tailors your navigation, cart, and order tools around what you need.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass glass-hover relative overflow-hidden rounded-3xl p-7">
              <div className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl font-display text-base font-bold ${
                f.tone === 'amber'
                  ? 'bg-[var(--color-amber-soft)] text-[var(--color-amber-deep)]'
                  : f.tone === 'mint'
                  ? 'bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)]'
                  : 'bg-[var(--color-surface-mint)] text-[var(--color-accent)]'
              }`}>
                {f.num}
              </div>
              <h3 className="font-display text-xl text-[var(--color-fg)]">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Bottom CTA card */}
        <div className="glass mt-16 flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-br from-[#EBF6F3] via-[#FFFEFB] to-[#FEF3C7]/60 p-8 text-center sm:flex-row sm:p-12 sm:text-left">
          <div>
            <h3 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
              Ready to make your first <GradWord>fair deal</GradWord>?
            </h3>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Browse live listings now or create an account in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 shrink-0">
            <Button size="lg" variant="amber" onClick={() => navigate('/browse')}>Browse now</Button>
            <Button size="lg" onClick={() => navigate(ctaTo)}>{ctaLabel}</Button>
          </div>
        </div>
      </section>
    </div>
  );
}
