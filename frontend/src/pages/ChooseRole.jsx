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
    showToast(role === 'seller' ? 'Seller Studio · Amber theme active' : 'Buyer Space · Teal theme active');
    navigate(role === 'seller' ? '/sell' : '/browse');
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-4xl flex-col items-center justify-center px-5 py-16 text-center">
      <Badge tone="teal" className="mb-4">Welcome to U-decide</Badge>
      <h1 className="fade-up font-display text-3xl sm:text-5xl leading-tight text-[var(--color-fg)]">
        Choose your <GradWord>mode</GradWord> today
      </h1>
      <p className="mt-3 max-w-md text-sm sm:text-base text-[var(--color-muted)]">
        Hover a card to preview how the entire app shifts between{' '}
        <span className="font-bold teal-text">Teal (Buyer)</span> and{' '}
        <span className="font-bold amber-text">Amber (Seller)</span>.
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
            className="glass flex h-full w-full cursor-pointer flex-col items-start gap-4 rounded-3xl border-[#0F766E]/25 bg-gradient-to-br from-[#FFFEFB] via-[#FFFEFB] to-[#CCFBF1]/55 p-8 text-left shadow-lg transition hover:border-[#0F766E]/55"
          >
            <div className="flex w-full items-center justify-between">
              <BrandMark size={46} tone="teal" />
              <span className="rounded-full bg-[#CCFBF1] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                Teal Theme
              </span>
            </div>
            <div>
              <span className="font-display text-2xl text-[#0F2926]">I want to Buy</span>
              <p className="mt-2 text-sm leading-relaxed text-[#4D6B66]">
                Browse curated listings, negotiate private prices in chat, and check out with complete peace of mind.
              </p>
            </div>
            <span className="mt-auto pt-2 text-sm font-bold text-[#0F766E]">Enter Buyer Space →</span>
          </button>
        </TiltCard>

        <TiltCard
          maxTilt={9}
          scale={1.03}
          onMouseEnter={() => setPreviewTheme('seller')}
          className="rounded-3xl"
        >
          <button
            type="button"
            onClick={() => pick('seller')}
            className="glass flex h-full w-full cursor-pointer flex-col items-start gap-4 rounded-3xl border-[#D97706]/25 bg-gradient-to-br from-[#FFFCF6] via-[#FFFCF6] to-[#FEF3C7]/75 p-8 text-left shadow-lg transition hover:border-[#D97706]/55"
          >
            <div className="flex w-full items-center justify-between">
              <BrandMark size={46} tone="amber" />
              <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#B45309]">
                Amber Theme
              </span>
            </div>
            <div>
              <span className="font-display text-2xl text-[#2B1D0C]">I want to Sell</span>
              <p className="mt-2 text-sm leading-relaxed text-[#786042]">
                Post items in seconds, accept buyer offers, and track all your sales &amp; earnings in one place.
              </p>
            </div>
            <span className="mt-auto pt-2 text-sm font-bold text-[#D97706]">Enter Seller Studio →</span>
          </button>
        </TiltCard>
      </div>
    </div>
  );
}
