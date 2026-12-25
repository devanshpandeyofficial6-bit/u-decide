import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { GradWord, Badge } from '../components/ui';

export default function ChooseRole() {
  const { setMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const pick = (role) => {
    setMode(role);
    showToast(role === 'seller' ? 'Switched to selling mode' : 'Switched to buying mode');
    navigate(role === 'seller' ? '/sell' : '/browse');
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center px-5 py-16 text-center">
      <Badge tone="teal" className="mb-4">Welcome to Mol-Bhaav</Badge>
      <h1 className="fade-up font-display text-3xl sm:text-4xl leading-tight text-[var(--color-fg)]">
        How are you using <GradWord>Mol-Bhaav</GradWord> today?
      </h1>
      <p className="mt-3 text-sm sm:text-base text-[var(--color-muted)]">
        Switch between buying and selling anytime from the top navigation bar.
      </p>

      <div className="mt-10 grid w-full gap-5 sm:grid-cols-2">
        {[
          {
            role: 'buyer',
            badge: 'Explore & Negotiate',
            label: 'I want to Buy',
            desc: <>Browse curated <span className="font-semibold grad-text">listings</span>, send private offers, and check out safely.</>,
            tone: 'teal',
          },
          {
            role: 'seller',
            badge: 'List & Earn',
            label: 'I want to Sell',
            desc: <>Post items with <span className="font-semibold amber-text">instant WebP</span> photos, chat with buyers, and track sales.</>,
            tone: 'amber',
          },
        ].map((r) => (
          <button
            key={r.role}
            type="button"
            onClick={() => pick(r.role)}
            className="glass glass-hover fade-up relative flex cursor-pointer flex-col items-start gap-3 overflow-hidden rounded-3xl p-8 text-left"
          >
            <Badge tone={r.tone}>{r.badge}</Badge>
            <span className="font-display text-2xl text-[var(--color-fg)]">{r.label}</span>
            <span className="text-sm leading-relaxed text-[var(--color-muted)]">{r.desc}</span>
            <span className={`mt-3 text-sm font-bold ${r.tone === 'amber' ? 'amber-text' : 'grad-text'}`}>
              Continue →
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
