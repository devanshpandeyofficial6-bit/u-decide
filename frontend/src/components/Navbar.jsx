import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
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
        `relative px-3 py-1.5 text-sm font-semibold rounded-full transition-colors ${
          isActive
            ? 'bg-[var(--color-mint-soft)]/80 text-[var(--color-accent-deep)]'
            : 'text-[var(--color-muted)] hover:bg-[var(--color-surface-mint)] hover:text-[var(--color-fg)]'
        }`
      }
    >
      {children}
    </NavLink>
  );
}

function MobileNavItem({ to, children, onClick }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `block rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
          isActive
            ? 'bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)]'
            : 'text-[var(--color-muted)] hover:bg-[var(--color-surface-mint)] hover:text-[var(--color-fg)]'
        }`
      }
    >
      {children}
    </NavLink>
  );
}

export default function Navbar() {
  const { auth, isLoggedIn, mode, role, activeTheme, setMode, logout } = useAuth();
  const { cartCount } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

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

  const handleSwitchRole = () => {
    closeMenu();
    navigate('/choose-role');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-[var(--color-bg)]/92 backdrop-blur-md transition-colors duration-200 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-4 sm:px-6 lg:px-8">
        <NavLink to="/" className="flex items-center gap-2 shrink-0 group">
          <div className="transition-transform duration-200 group-hover:scale-[1.03]">
            <BrandWordmark height={34} className="!h-7 sm:!h-9" />
          </div>
          <span className="hidden rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--color-accent-deep)] xl:inline-flex">
            {activeTheme === 'seller' ? 'Seller' : 'Buyer'}
          </span>
        </NavLink>

        <nav className="hidden md:flex items-center gap-1.5" aria-label="Primary navigation">
          <NavItem to="/browse">Browse</NavItem>
          {isLoggedIn && mode === 'seller' && <NavItem to="/sell">Sell</NavItem>}
          {isLoggedIn && mode === 'seller' && <NavItem to="/my-listings">My Listings</NavItem>}
          {isLoggedIn && mode === 'buyer' && (
            <NavItem to="/cart">
              <span className="inline-flex items-center gap-1.5">
                Cart
                {cartCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-amber)] px-1 text-[10px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </span>
            </NavItem>
          )}
          {isLoggedIn && <NavItem to="/messages">Messages</NavItem>}
          {isLoggedIn && <NavItem to="/orders">{mode === 'seller' ? 'Sales' : 'Orders'}</NavItem>}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle />
          {isLoggedIn ? (
            <>
              {mode && (
                <div
                  className="hidden sm:inline-flex items-center rounded-full border border-[var(--color-border)] bg-white/85 p-0.5 shadow-xs"
                  role="group"
                  aria-label="Switch Buyer or Seller mode"
                >
                  <button
                    type="button"
                    onClick={() => quickSwitchMode('buyer')}
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition-all duration-300 ${
                      mode === 'buyer'
                        ? 'bg-[#0D5C63] text-white shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[#3BB8A1]'
                    }`}
                  >
                    Buy
                  </button>
                  <button
                    type="button"
                    onClick={() => quickSwitchMode('seller')}
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition-all duration-300 ${
                      mode === 'seller'
                        ? 'bg-[#E89A2D] text-[#082E32] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[#E89A2D]'
                    }`}
                  >
                    Sell
                  </button>
                </div>
              )}
              {role === 'admin' && (
                <span className="hidden lg:inline-flex rounded-full border border-[var(--color-accent)]/25 bg-[var(--color-mint-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent-deep)]">
                  Admin
                </span>
              )}
              <span className="hidden xl:inline max-w-[9rem] truncate text-xs font-semibold text-[var(--color-fg)]/75">
                {auth?.name || auth?.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="hidden md:inline-flex cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-fg)]/80 transition hover:border-[var(--color-accent)]/40 hover:text-[var(--color-accent-deep)]"
              >
                Log out
              </button>
            </>
          ) : (
            <NavLink
              to="/login"
              className="btn-grad rounded-full px-4 py-2 text-xs font-semibold"
            >
              Log in
            </NavLink>
          )}

          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-white text-[var(--color-fg)] transition hover:border-[var(--color-accent)]/40 md:hidden"
          >
            {menuOpen ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-card)]/98 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]">
          <nav className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3">
            <MobileNavItem to="/browse" onClick={closeMenu}>Browse</MobileNavItem>
            {isLoggedIn && mode === 'seller' && <MobileNavItem to="/sell" onClick={closeMenu}>Sell an item</MobileNavItem>}
            {isLoggedIn && mode === 'seller' && <MobileNavItem to="/my-listings" onClick={closeMenu}>My Listings</MobileNavItem>}
            {isLoggedIn && mode === 'buyer' && (
              <MobileNavItem to="/cart" onClick={closeMenu}>
                Cart{cartCount > 0 ? ` (${cartCount})` : ''}
              </MobileNavItem>
            )}
            {isLoggedIn && <MobileNavItem to="/messages" onClick={closeMenu}>Messages</MobileNavItem>}
            {isLoggedIn && (
              <MobileNavItem to="/orders" onClick={closeMenu}>
                {mode === 'seller' ? 'Sales' : 'Orders'}
              </MobileNavItem>
            )}

            {isLoggedIn && (
              <div className="mt-2 flex items-center gap-2 border-t border-[var(--color-border)] pt-3">
                {mode && (
                  <button
                    type="button"
                    onClick={handleSwitchRole}
                    className="flex-1 rounded-full border border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)] px-3 py-2 text-xs font-bold text-[var(--color-amber-deep)]"
                  >
                    {mode === 'seller' ? 'Selling' : 'Buying'} · Switch
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 rounded-full border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-fg)]"
                >
                  Log out
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
