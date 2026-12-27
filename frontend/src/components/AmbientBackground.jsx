import { useAuth } from '../context/AuthContext';

/**
 * GPU-composited crossfading blurred backdrop:
 *  - Buyer: emerald botanical petals (/bg/buyer-bg.jpg)
 *  - Seller: velvet maroon marble waves (/bg/seller-bg.jpg)
 * Crossfades smoothly via opacity only (never re-animating filter: blur).
 */
export default function AmbientBackground() {
  const { activeTheme } = useAuth();
  const isSeller = activeTheme === 'seller';

  return (
    <div
      aria-hidden="true"
      className="ambient-bg-root pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className={`ambient-bg-layer ${!isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/buyer-bg.jpg')" }}
      />
      <div
        className={`ambient-bg-layer ${isSeller ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/bg/seller-bg.jpg')" }}
      />
      <div className="ambient-bg-veil" />
    </div>
  );
}
