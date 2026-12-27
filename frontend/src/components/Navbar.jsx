import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { BrandWordmark } from './BrandMark';
import ThemeToggle from './ThemeToggle';

function NavItem({ to, children }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `whitespace-nowrap px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
          isActive
            ? 'text-[var(--color-fg)] underline decoration-[var(--color-accent)] decoration-[1.5px] underline-offset-[6px]'
            : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
        }`
      }
    >
      {children}
    </NavLink>
  );
}

export default function Navbar() {
  const { isLoggedIn, mode, activeTheme, setMode, logout } = useAuth();
  const { cartCount } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isSeller = activeTheme === 'seller';
  const closeMenu = () => setMenuOpen(false);

  const handleLogout = async () => {
    await logout();
    showToast('Logged out safely');
    closeMenu();
    navigate('/browse');
  };

  const quickSwitchMode = (nextMode) => {
    setMode(nextMode);
    showToast(nextMode === 'seller' ? 'Switched to Seller mode' : 'Switched to Buyer mode');
    closeMenu();
    navigate(nextMode === 'seller' ? '/sell' : '/browse');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-[var(--color-bg)]/94 backdrop-blur-md">
      {/* Slim editorial announcement strip */}
      <div className="bg-[var(--color-announcement)] px-4 py-1.5 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--color-announcement-fg)]">
        <span className="hidden sm:inline">Direct bargaining  ·  Zero-gas offers  ·  Atomic checkout on Base Sepolia</span>
        <span className="sm:hidden">Direct deals  ·  Zero-gas offers</span>
      </div>

      {/* Single-line luxury editorial nav */}
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: minimal uppercase nav links on desktop, wordmark on mobile */}
        <div className="flex items-center gap-4">
          <NavLink to="/" className="flex shrink-0 items-center gap-2 transition-transform hover:scale-[1.02]">
            <BrandWordmark height={34} className="!h-7 sm:!h-8" />
          </NavLink>

          <nav className="hidden md:flex items-center gap-1 lg:gap-2" aria-label="Primary navigation">
            <NavItem to="/browse">Catalog</NavItem>
            {isLoggedIn && mode === 'seller' && <NavItem to="/sell">Sell</NavItem>}
            {isLoggedIn && mode === 'seller' && <NavItem to="/my-listings">Listings</NavItem>}
            {isLoggedIn && <NavItem to="/messages">Messages</NavItem>}
            {isLoggedIn && <NavItem to="/orders">{mode === 'seller' ? 'Sales' : 'Orders'}</NavItem>}
          </nav>
        </div>

        {/* Right: minimalist icon actions + Buy/Sell switcher */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {isLoggedIn && mode && (
            <div
              className="hidden sm:inline-flex items-center rounded-[4px] border border-[var(--color-border)] bg-[var(--color-card)] p-0.5"
              role="group"
              aria-label="Switch Buyer or Seller mode"
            >
              <button
                type="button"
                onClick={() => quickSwitchMode('buyer')}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  !isSeller ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => quickSwitchMode('seller')}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  isSeller ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Sell
              </button>
            </div>
          )}

          <Link
            to="/browse"
            aria-label="Search listings"
            className="hidden sm:grid h-8 w-8 place-items-center text-[var(--color-fg)]/80 transition hover:text-[var(--color-accent)]"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </Link>

          {isLoggedIn && mode === 'buyer' && (
            <Link
              to="/cart"
              aria-label={`Cart (${cartCount})`}
              className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--color-fg)]/85 transition hover:text-[var(--color-accent)]"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 7h12l1 13H5L6 7z" />
                <path d="M9 7a3 3 0 0 1 6 0" />
              </svg>
              <span className="font-mono text-[11px]">({cartCount})</span>
            </Link>
          )}

          <ThemeToggle />

          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="hidden md:inline-flex cursor-pointer rounded-[4px] border border-[var(--color-border)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-fg)]/80 transition hover:border-[var(--color-fg)]"
            >
              Sign out
            </button>
          ) : (
            <NavLink
              to="/login"
              className="btn-grad rounded-[4px] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em]"
            >
              Sign in
            </NavLink>
          )}

          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--color-border)] text-[var(--color-fg)] md:hidden"
          >
            {menuOpen ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Minimal mobile dropdown */}
      {menuOpen && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-card)] md:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 text-[11px] font-medium uppercase tracking-[0.16em]">
            <Link to="/browse" onClick={closeMenu} className="rounded-[6px] px-3 py-2.5 hover:bg-[var(--color-surface-mint)]">Catalog</Link>
            {isLoggedIn && mode === 'seller' && <Link to="/sell" onClick={closeMenu} className="rounded-[6px] px-3 py-2.5 hover:bg-[var(--color-surface-mint)]">Sell an item</Link>}
            {isLoggedIn && mode === 'seller' && <Link to="/my-listings" onClick={closeMenu} className="rounded-[6px] px-3 py-2.5 hover:bg-[var(--color-surface-mint)]">My listings</Link>}
            {isLoggedIn && <Link to="/messages" onClick={closeMenu} className="rounded-[6px] px-3 py-2.5 hover:bg-[var(--color-surface-mint)]">Messages</Link>}
            {isLoggedIn && <Link to="/orders" onClick={closeMenu} className="rounded-[6px] px-3 py-2.5 hover:bg-[var(--color-surface-mint)]">{mode === 'seller' ? 'Sales' : 'Orders'}</Link>}
            {isLoggedIn && (
              <div className="mt-2 flex gap-2 border-t border-[var(--color-border)] pt-3">
                <button
                  type="button"
                  onClick={() => quickSwitchMode(mode === 'seller' ? 'buyer' : 'seller')}
                  className="flex-1 rounded-[4px] border border-[var(--color-border)] py-2 text-[10px] font-semibold uppercase tracking-[0.14em]"
                >
                  Switch to {mode === 'seller' ? 'Buyer' : 'Seller'}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 rounded-[4px] border border-[var(--color-sale)]/30 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-sale)]"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
