import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

/**
 * Leafora-inspired sticky mobile bottom navigation bar (shown on < md screens).
 */
export default function MobileBottomNav() {
  const { isLoggedIn, mode } = useAuth();
  const { cartCount } = useCart();

  const items = [
    {
      to: '/',
      label: 'Home',
      end: true,
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z" />
        </svg>
      ),
    },
    {
      to: '/browse',
      label: 'Browse',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      ),
    },
    mode === 'seller'
      ? {
          to: '/sell',
          label: 'Sell',
          icon: (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v8M8 12h8" />
            </svg>
          ),
        }
      : {
          to: isLoggedIn ? '/cart' : '/login',
          label: isLoggedIn ? 'Cart' : 'Account',
          badge: isLoggedIn && cartCount > 0 ? cartCount : 0,
          icon: isLoggedIn ? (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 7h12l1 13H5L6 7z" />
              <path d="M9 7a3 3 0 0 1 6 0" />
            </svg>
          ) : (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
            </svg>
          ),
        },
    {
      to: isLoggedIn ? '/messages' : '/login',
      label: 'Chat',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      to: isLoggedIn ? '/orders' : '/choose-role',
      label: mode === 'seller' ? 'Sales' : 'Orders',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      ),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-card)]/96 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 py-1.5">
        {items.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-0.5 rounded-[10px] py-1.5 text-[10px] font-medium tracking-[0.06em] transition-colors ${
                isActive ? 'text-[var(--color-fg)]' : 'text-[var(--color-muted)]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative grid h-7 w-10 place-items-center rounded-[8px] transition-colors ${
                    isActive ? 'bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)]' : ''
                  }`}
                >
                  {item.icon}
                  {item.badge > 0 && (
                    <span className="absolute -top-0.5 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--color-amber)] px-1 text-[9px] font-bold text-[#FAF7F2]">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
