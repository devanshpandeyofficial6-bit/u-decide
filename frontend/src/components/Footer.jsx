import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';

export default function Footer({ className = '' }) {
  const [email, setEmail] = useState('');
  const { showToast } = useToast();

  const onSubscribe = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    showToast('Thanks for joining U-decide updates.');
    setEmail('');
  };

  return (
    <footer className={`mt-16 bg-[var(--color-band)] text-[var(--color-band-fg)] transition-colors duration-300 sm:mt-20 ${className}`}>
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4 sm:px-8">
        <div>
          <div className="font-display text-3xl font-medium tracking-wide">U-decide</div>
          <p className="mt-3 max-w-xs text-xs leading-relaxed opacity-70">
            A calm, curated marketplace where every price is a conversation between real people.
          </p>
        </div>

        <div>
          <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-90">Explore</h4>
          <ul className="space-y-2 text-xs opacity-70">
            <li><Link to="/browse" className="transition hover:opacity-100">Catalog</Link></li>
            <li><Link to="/sell" className="transition hover:opacity-100">Sell an item</Link></li>
            <li><Link to="/messages" className="transition hover:opacity-100">Messages</Link></li>
            <li><Link to="/orders" className="transition hover:opacity-100">Orders &amp; receipts</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-90">Experience</h4>
          <ul className="space-y-2 text-xs opacity-70">
            <li><Link to="/choose-role" className="transition hover:opacity-100">Switch Buyer / Seller</Link></li>
            <li><Link to="/cart" className="transition hover:opacity-100">Your cart</Link></li>
            <li><Link to="/login" className="transition hover:opacity-100">Sign in</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-90">Fresh Drops</h4>
          <p className="mb-3 text-xs opacity-70">Occasional notes on curated finds and platform updates.</p>
          <form onSubmit={onSubscribe} className="flex overflow-hidden rounded-[4px] border border-current/20 bg-current/[0.06]">
            <input
              type="email"
              required
              placeholder="Enter email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs text-current placeholder-current/50 outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer bg-[var(--color-band-fg)] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-band)] transition hover:opacity-90"
            >
              Join
            </button>
          </form>
        </div>
      </div>

      <div className="border-t border-current/12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-5 py-5 text-[11px] opacity-55 sm:flex-row sm:px-8">
          <span>© {new Date().getFullYear()} U-decide. All rights reserved.</span>
          <span className="uppercase tracking-[0.16em]">Direct · Fair · Verified</span>
        </div>
      </div>
    </footer>
  );
}
