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
 * Full transparent H2 U-decide wordmark lockup — native dark & light rendering
 * (zero white box behind the logo, mathematically spaced so "decid" never overlaps "e").
 */
export function BrandWordmark({ height = 40, className = '', tone = 'auto' }) {
  const { activeTheme, isDark } = useAuth();
  const isSeller = tone === 'amber' ? true : tone === 'teal' ? false : activeTheme === 'seller';

  const wordColor = isDark ? (isSeller ? '#FCF2F4' : '#EDF2EC') : isSeller ? '#442C34' : '#161614';
  const uBodyColor = isDark ? (isSeller ? '#FCF2F4' : '#EDF2EC') : isSeller ? '#442C34' : '#1E3F39';
  const uHeadColor = isDark ? (isSeller ? '#FCF2F4' : '#EDF2EC') : isSeller ? '#442C34' : '#1E3F39';
  const uSmileColor = isSeller ? '#B4CFA8' : '#E5AFC0';
  const uHandColor = isSeller ? '#B4CFA8' : '#E5AFC0';

  const eBodyColor = isSeller ? (isDark ? '#F2C6D1' : '#D693A5') : isDark ? '#EDF2EC' : '#161614';
  const eHeadColor = isSeller ? (isDark ? '#F9DDE4' : '#E9BAC6') : isDark ? '#B4CFA8' : '#1E3F39';
  const eSmileColor = isDark ? '#181214' : '#442C34';
  const eHandColor = isSeller ? '#B4CFA8' : '#E5AFC0';

  const dashColor = isSeller ? '#E5AFC0' : isDark ? '#B4CFA8' : '#1E3F39';
  const dotArcColor = isSeller ? (isDark ? '#F2C6D1' : '#E5AFC0') : isDark ? '#B4CFA8' : '#1E3F39';
  const centerDot = isSeller ? '#B4CFA8' : '#E5AFC0';
  const arrowColor = isSeller ? (isDark ? '#B4CFA8' : '#1E3F39') : isDark ? '#F2C6D1' : '#E5AFC0';

  const width = Math.round((height * 430) / 228);

  return (
    <svg
      viewBox="60 4 430 232"
      width={width}
      height={height}
      style={{ height, width: 'auto' }}
      className={`logo-smooth-colors block shrink-0 overflow-visible select-none ${className}`}
      role="img"
      aria-label="U-decide"
    >
      {/* Dotted arc */}
      <path
        d="M 104 58 Q 274 -8 442 58"
        fill="none"
        stroke={dotArcColor}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray="1 15"
      />
      <circle cx="273" cy="25" r="6.8" fill={centerDot} />

      {/* Hyphen */}
      <rect x="148" y="128" width="34" height="13" rx="6.5" fill={dashColor} />

      {/* Wordmark middle letters — locked x=196..392 (clear gap before e!) */}
      <text
        x="196"
        y="162"
        fill={wordColor}
        fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
        fontWeight="800"
        fontSize="82"
        textLength="196"
        lengthAdjust="spacing"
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

      {/* `e` seller character (x=411..469) */}
      <g>
        <circle cx="442" cy="70" r="18" fill={eHeadColor} />
        <circle cx="435" cy="65" r="3" fill="#082E32" />
        <path d="M 432 73 Q 439 80 447 73" fill="none" stroke={eSmileColor} strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M 416 132 H 469 C 469 109 457 96 441 96 C 423 96 411 111 411 132 C 411 153 424 167 444 167 C 455 167 463 163 469 156"
          fill="none"
          stroke={eBodyColor}
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="404" cy="108" r="6" fill={eHandColor} />
      </g>

      {/* Negotiation arrow underneath */}
      <path
        d="M 104 196 Q 273 238 442 196"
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
        d="M 428 184 L 450 194 L 438 214"
        fill="none"
        stroke={arrowColor}
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
