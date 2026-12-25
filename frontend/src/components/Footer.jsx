import { Link } from 'react-router-dom';
import logoMark from '../assets/logo-mark.png';

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-[var(--color-border)] bg-[var(--color-card)]/75">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-mint)]/60 bg-[var(--color-surface-mint)] p-1">
            <img src={logoMark} alt="" width="28" height="28" className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="font-display text-base grad-text">Mol-Bhaav</div>
            <div className="text-xs text-[var(--color-muted)]">Where every price is a conversation.</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-[var(--color-muted)]">
          <Link to="/browse" className="transition hover:text-[var(--color-accent)]">Browse</Link>
          <Link to="/sell" className="transition hover:text-[var(--color-accent)]">Sell</Link>
          <Link to="/messages" className="transition hover:text-[var(--color-accent)]">Messages</Link>
          <Link to="/orders" className="transition hover:text-[var(--color-accent)]">Orders</Link>
        </div>

        <div className="text-[11px] font-medium text-[var(--color-muted)]/80">
          © {new Date().getFullYear()} Mol-Bhaav Marketplace
        </div>
      </div>
    </footer>
  );
}
