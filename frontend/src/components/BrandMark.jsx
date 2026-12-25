import { useAuth } from '../context/AuthContext';
import buyerIcon from '../assets/brand/h2-buyer-icon-512.png';
import sellerIcon from '../assets/brand/h2-seller-icon-512.png';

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
 * Full transparent H2 U-decide wordmark lockup — native dark-mode & light-mode rendering
 * (zero white box behind the logo). Matches the exact H2 brand guide palette:
 *  - Buyer Light: #0D5C63 / #082E32 ink, #3BB8A1 mint, #E89A2D amber arrow
 *  - Buyer Dark:  #EEF6F6 off-white, #3BB8A1 mint, #E89A2D amber arrow
 *  - Seller Light: #082E32 ink, #9C5604 deep amber 'e', #E89A2D warm amber dash/arrow
 *  - Seller Dark:  #FAF3E6 off-white, #F3B353 gold 'e', #E89A2D warm amber dash/arrow
 */
export function BrandWordmark({ height = 40, className = '', tone = 'auto' }) {
  const { activeTheme, isDark } = useAuth();
  const isSeller = tone === 'amber' ? true : tone === 'teal' ? false : activeTheme === 'seller';

  const wordColor = isDark ? (isSeller ? '#FAF3E6' : '#EEF6F6') : isSeller ? '#082E32' : '#0D5C63';
  const uBodyColor = isDark ? (isSeller ? '#FAF3E6' : '#EEF6F6') : isSeller ? '#0D5C63' : '#082E32';
  const uHeadColor = isDark ? (isSeller ? '#FAF3E6' : '#EEF6F6') : isSeller ? '#0D5C63' : '#082E32';
  const uSmileColor = isSeller ? '#3BB8A1' : '#E89A2D';
  const uHandColor = isSeller ? '#3BB8A1' : '#E89A2D';

  const eBodyColor = isSeller ? (isDark ? '#F3B353' : '#9C5604') : isDark ? '#EEF6F6' : '#0D5C63';
  const eHeadColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const eSmileColor = '#082E32';
  const eHandColor = isSeller ? '#3BB8A1' : '#E89A2D';

  const dashColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const dotArcColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const centerDot = isSeller ? '#3BB8A1' : '#E89A2D';
  const arrowColor = isSeller ? '#F3B353' : '#E89A2D';

  const width = Math.round((height * 510) / 238);

  return (
    <svg
      viewBox="60 6 392 228"
      width={width}
      height={height}
      style={{ height, width: 'auto' }}
      className={`block shrink-0 overflow-visible select-none ${className}`}
      role="img"
      aria-label="U-decide"
    >
      {/* Dotted arc */}
      <path
        d="M 106 58 Q 256 -2 406 58"
        fill="none"
        stroke={dotArcColor}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray="1 15"
      />
      <circle cx="256" cy="27" r="6.8" fill={centerDot} />

      {/* Hyphen */}
      <rect x="146" y="128" width="42" height="13" rx="6.5" fill={dashColor} />

      {/* Wordmark middle letters */}
      <text
        x="196"
        y="162"
        fill={wordColor}
        fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
        fontWeight="800"
        fontSize="94"
        letterSpacing="-5"
      >
        decid
      </text>

      {/* `u` buyer character */}
      <g>
        <circle cx="104" cy="70" r="18" fill={uHeadColor} />
        <circle cx="111" cy="65" r="3" fill={isDark ? '#082E32' : '#FFFEFB'} />
        <path d="M 99 74 Q 106 81 114 73" fill="none" stroke={uSmileColor} strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M 80 98 V 134 C 80 156 91 168 106 168 C 121 168 131 156 131 134 V 98"
          fill="none"
          stroke={uBodyColor}
          strokeWidth="22"
          strokeLinecap="round"
        />
        <circle cx="137" cy="96" r="6.5" fill={uHandColor} />
      </g>

      {/* `e` seller character */}
      <g>
        <circle cx="406" cy="70" r="18" fill={eHeadColor} />
        <circle cx="399" cy="65" r="3" fill="#082E32" />
        <path d="M 396 73 Q 403 80 411 73" fill="none" stroke={eSmileColor} strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M 378 132 H 433 C 433 108 421 96 404 96 C 385 96 373 111 373 132 C 373 153 386 167 407 167 C 419 167 427 163 433 156"
          fill="none"
          stroke={eBodyColor}
          strokeWidth="19"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="368" cy="108" r="6" fill={eHandColor} />
      </g>

      {/* Negotiation arrow underneath */}
      <path
        d="M 104 196 Q 256 236 408 196"
        fill="none"
        stroke={arrowColor}
        strokeWidth="11"
        strokeLinecap="round"
      />
      <path
        d="M 118 184 L 96 194 L 108 214"
        fill="none"
        stroke={arrowColor}
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 394 184 L 416 194 L 404 214"
        fill="none"
        stroke={arrowColor}
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
