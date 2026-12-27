import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { GradWord, Badge } from '../components/ui';
import BrandMark from '../components/BrandMark';
import TiltCard from '../components/TiltCard';

export default function ChooseRole() {
  const { setMode, setPreviewTheme } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const pick = (role) => {
    setMode(role);
    showToast(role === 'seller' ? 'Switched to Seller mode' : 'Switched to Buyer mode');
    navigate(role === 'seller' ? '/sell' : '/browse');
  };

  return (
    <div className="mx-auto flex min-h-[75dvh] max-w-4xl flex-col items-center justify-center px-4 py-10 text-center sm:px-6 sm:py-16">
      <Badge tone="teal" className="mb-4">Welcome to U-decide</Badge>
      <h1 className="fade-up font-display text-3xl sm:text-5xl leading-tight text-[var(--color-fg)]">
        Choose your <GradWord>mode</GradWord> today
      </h1>
      <p className="mt-3 max-w-md text-sm sm:text-base text-[var(--color-muted)]">
        Switch seamlessly between <span className="font-bold teal-text">buying</span> and{' '}
        <span className="font-bold amber-text">selling</span> anytime from the top bar.
      </p>

      <div className="mt-10 grid w-full gap-6 sm:grid-cols-2">
        <TiltCard
          maxTilt={9}
          scale={1.03}
          onMouseEnter={() => setPreviewTheme('buyer')}
          className="rounded-3xl"
        >
          <button
            type="button"
            onClick={() => pick('buyer')}
            className="editorial-card flex h-full w-full cursor-pointer flex-col items-start gap-4 p-7 text-left sm:p-8"
            style={{ backgroundImage: 'linear-gradient(135deg, var(--color-card) 30%, rgba(180, 207, 168, 0.16) 100%)' }}
          >
            <div className="flex w-full items-center justify-between">
              <BrandMark size={46} tone="teal" />
              <span className="rounded-[4px] bg-[var(--color-teal-soft)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1E3F39]">
                Buyer Mode
              </span>
            </div>
            <div>
              <span className="font-display text-3xl font-medium text-[var(--color-fg)]">I want to Buy</span>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
                Browse curated listings, negotiate private prices in chat, and check out with complete peace of mind.
              </p>
            </div>
            <span className="mt-auto pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] teal-text">Start browsing →</span>
          </button>
        </TiltCard>

        <TiltCard
          maxTilt={9}
          scale={1.03}
          onMouseEnter={() => setPreviewTheme('seller')}
          className="rounded-[18px]"
        >
          <button
            type="button"
            onClick={() => pick('seller')}
            className="editorial-card flex h-full w-full cursor-pointer flex-col items-start gap-4 p-7 text-left sm:p-8"
            style={{ backgroundImage: 'linear-gradient(135deg, var(--color-card) 30%, rgba(217, 159, 168, 0.22) 100%)' }}
          >
            <div className="flex w-full items-center justify-between">
              <BrandMark size={46} tone="amber" />
              <span className="rounded-[4px] bg-[#F4E1E4] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#582D3B]">
                Seller Mode
              </span>
            </div>
            <div>
              <span className="font-display text-3xl font-medium text-[var(--color-fg)]">I want to Sell</span>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
                Post items in seconds, accept buyer offers, and track all your sales &amp; earnings in one place.
              </p>
            </div>
            <span className="mt-auto pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] amber-text">Continue →</span>
          </button>
        </TiltCard>
      </div>
    </div>
  );
}
