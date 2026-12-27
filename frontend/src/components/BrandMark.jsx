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

  const wordColor = isDark ? (isSeller ? '#FAF0F2' : '#EEF6F6') : isSeller ? '#4A0E22' : '#0D5C63';
  const uBodyColor = isDark ? (isSeller ? '#FAF0F2' : '#EEF6F6') : isSeller ? '#0D5C63' : '#082E32';
  const uHeadColor = isDark ? (isSeller ? '#FAF0F2' : '#EEF6F6') : isSeller ? '#0D5C63' : '#082E32';
  const uSmileColor = isSeller ? '#3BB8A1' : '#B44C6B';
  const uHandColor = isSeller ? '#3BB8A1' : '#9E3354';

  const eBodyColor = isSeller ? (isDark ? '#C96380' : '#7A1E3A') : isDark ? '#53CBB5' : '#0D5C63';
  const eHeadColor = isSeller ? (isDark ? '#B44C6B' : '#8C2344') : '#3BB8A1';
  const eSmileColor = isSeller ? '#FAF0F2' : '#082E32';
  const eHandColor = isSeller ? '#3BB8A1' : '#9E3354';

  const dashColor = isSeller ? '#9E3354' : '#3BB8A1';
  const dotArcColor = isSeller ? '#9E3354' : '#3BB8A1';
  const centerDot = isSeller ? '#3BB8A1' : '#9E3354';
  const arrowColor = isSeller ? (isDark ? '#3BB8A1' : '#0D5C63') : isDark ? '#C96380' : '#7A1E3A';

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
      <rect x="148" y="130" width="34" height="9" rx="4.5" fill={dashColor} />

      {/* Wordmark middle letters — locked x=196..392 (clear gap before e!) */}
      <text
        x="196"
        y="162"
        fill={wordColor}
        fontFamily="'Cormorant Garamond', Georgia, serif"
        fontWeight="700"
        fontSize="102"
        textLength="196"
        lengthAdjust="spacing"
      >
        decid
      </text>

      {/* `u` buyer character (Cormorant Garamond serif) */}
      <g>
        <circle cx="104" cy="68" r="18" fill={uHeadColor} />
        <circle cx="111" cy="63" r="3" fill={isDark ? '#082E32' : '#FFFEFB'} />
        <path d="M 99 72 Q 106 79 114 71" fill="none" stroke={uSmileColor} strokeWidth="2.8" strokeLinecap="round" />
        <text
          x="104"
          y="162"
          textAnchor="middle"
          fill={uBodyColor}
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="136"
        >
          u
        </text>
        <circle cx="141" cy="98" r="6" fill={uHandColor} />
      </g>

      {/* `e` seller character (Cormorant Garamond serif, clear gap after "decid") */}
      <g>
        <circle cx="440" cy="68" r="18" fill={eHeadColor} />
        <circle cx="433" cy="63" r="3" fill="#082E32" />
        <path d="M 430 71 Q 437 78 445 71" fill="none" stroke={eSmileColor} strokeWidth="2.8" strokeLinecap="round" />
        <text
          x="440"
          y="162"
          textAnchor="middle"
          fill={eBodyColor}
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="136"
        >
          e
        </text>
        <circle cx="403" cy="108" r="6" fill={eHandColor} />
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
