import { useAuth } from '../context/AuthContext';
import buyerIcon from '../assets/brand/h2-buyer-icon-512.png';
import sellerIcon from '../assets/brand/h2-seller-icon-512.png';
import buyerWordmark from '../assets/brand/h2-buyer-light.png';
import sellerWordmark from '../assets/brand/h2-seller-light.png';

/**
 * Square H2 app icon mark — automatically switches between Buyer and Seller icons.
 */
export default function BrandMark({ size = 36, className = '', tone = 'auto', alt = 'U-decide' }) {
  const { activeTheme } = useAuth();
  const resolved = tone === 'amber' ? 'seller' : tone === 'teal' ? 'buyer' : activeTheme;
  const src = resolved === 'seller' ? sellerIcon : buyerIcon;

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-[22%] object-contain select-none transition-transform duration-300 ${className}`}
    />
  );
}

/**
 * Full H2 U-decide wordmark lockup — switches between Buyer & Seller variants.
 * On dark backgrounds, sits on a crisp subtle off-white plate for razor-sharp contrast.
 */
export function BrandWordmark({ height = 38, className = '', tone = 'auto' }) {
  const { activeTheme, isDark } = useAuth();
  const resolved = tone === 'amber' ? 'seller' : tone === 'teal' ? 'buyer' : activeTheme;
  const src = resolved === 'seller' ? sellerWordmark : buyerWordmark;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl transition-all duration-300 ${
        isDark ? 'bg-[#FAF6F0] px-2.5 py-1 shadow-sm ring-1 ring-white/15' : ''
      } ${className}`}
    >
      <img
        src={src}
        alt="U-decide"
        style={{ height, width: 'auto' }}
        className="block w-auto max-w-none object-contain select-none"
      />
    </span>
  );
}
