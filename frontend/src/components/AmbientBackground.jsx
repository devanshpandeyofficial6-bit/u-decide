import { useAuth } from '../context/AuthContext';

/**
 * GPU-composited crossfading blurred backdrops for all 4 themes:
 *  - Buyer · Light:  soft sage botanical watercolor (/bg/buyer-light-bg.jpg)
 *  - Seller · Light: soft baby-pink impasto clouds  (/bg/seller-light-bg.jpg)
 *  - Buyer · Dark:   deep emerald botanical petals  (/bg/buyer-bg.jpg)
 *  - Seller · Dark:  velvet maroon marble waves     (/bg/seller-bg.jpg)
 * Crossfades strictly via opacity so toggling is locked at 60/120fps.
 */
export default function AmbientBackground() {
  const { activeTheme, isDark } = useAuth();
  const isSeller = activeTheme === 'seller';

  return (
    <div
      aria-hidden="true"
      className="ambient-bg-root pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className={`ambient-bg-layer ambient-bg-light ${!isDark && !isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/buyer-light-bg.jpg')" }}
      />
      <div
        className={`ambient-bg-layer ambient-bg-light ${!isDark && isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/seller-light-bg.jpg')" }}
      />
      <div
        className={`ambient-bg-layer ${isDark && !isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/buyer-bg.jpg')" }}
      />
      <div
        className={`ambient-bg-layer ${isDark && isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/seller-bg.jpg')" }}
      />
      <div className="ambient-bg-veil" />
    </div>
  );
}
