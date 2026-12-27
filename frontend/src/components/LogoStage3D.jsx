import { useState, useRef, useId, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * Choreographed 3D U-decide Logo Stage:
 *  1) `u` jumps in from the left of the center line; `e` jumps in from the right.
 *  2) `u` pushes the line sideways into the `-` dash position, unveiling `decid`
 *     and sweeping out the double-headed negotiation arrow underneath.
 *  3) The glowing amber ball continuously glides along the exact dotted arc from `u` to `e`
 *     while the characters subtly bob in anticipation.
 *
 * Uses exact non-overlapping spacing (`decid` locked to x=196..396, `e` at x=412..472).
 */
export default function LogoStage3D({ className = '', compact = false }) {
  const { activeTheme, isDark } = useAuth();
  const [replayKey, setReplayKey] = useState(0);
  const stageRef = useRef(null);
  const cardRef = useRef(null);
  const rafRef = useRef(null);
  const uid = useId().replace(/:/g, '');
  const arcPathId = `ud-arc-${uid}`;

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const isSeller = activeTheme === 'seller';

  // Dark mode keeps original teal + burgundy; light mode uses soft pastel green + pastel pink
  const wordColor = isDark
    ? (isSeller ? '#FAF0F2' : '#EEF6F6')
    : (isSeller ? '#8A4E61' : '#4A7559');
  const uBodyColor = isDark
    ? (isSeller ? '#FAF0F2' : '#EEF6F6')
    : (isSeller ? '#6E9C7B' : '#E09AB0');
  const uHeadColor = isDark
    ? (isSeller ? '#FAF0F2' : '#EEF6F6')
    : (isSeller ? '#6E9C7B' : '#ECB4C5');
  const uSmileColor = isDark
    ? (isSeller ? '#3BB8A1' : '#B44C6B')
    : (isSeller ? '#FFF5F7' : '#5B3240');
  const uEyeColor = isDark ? '#082E32' : (isSeller ? '#FFFEFB' : '#5B3240');
  const uHandColor = isDark
    ? (isSeller ? '#3BB8A1' : '#9E3354')
    : '#9BC4A4';

  const eBodyColor = isDark
    ? (isSeller ? '#C96380' : '#53CBB5')
    : (isSeller ? '#E09AB0' : '#7AA887');
  const eHeadColor = isDark
    ? (isSeller ? '#B44C6B' : '#3BB8A1')
    : (isSeller ? '#ECB4C5' : '#9BC4A4');
  const eSmileColor = isDark
    ? (isSeller ? '#FAF0F2' : '#082E32')
    : (isSeller ? '#5B3240' : '#2F4F3A');
  const eHandColor = isDark
    ? (isSeller ? '#3BB8A1' : '#9E3354')
    : (isSeller ? '#9BC4A4' : '#E5A2B4');

  const dashColor = isDark
    ? (isSeller ? '#9E3354' : '#3BB8A1')
    : (isSeller ? '#E8A6B8' : '#9BC4A4');
  const arrowColor = isDark
    ? (isSeller ? '#3BB8A1' : '#C96380')
    : (isSeller ? '#92BE9B' : '#E3A0B2');
  const dotArcColor = isDark
    ? (isSeller ? '#9E3354' : '#3BB8A1')
    : (isSeller ? '#E8A6B8' : '#9BC4A4');
  const eEyeColor = isDark ? '#082E32' : (isSeller ? '#5B3240' : '#2F4F3A');
  const glowColor = isDark
    ? (isSeller ? '#8C2344' : '#3BB8A1')
    : (isSeller ? '#ECB4C5' : '#9BC4A4');

  const onMove = (e) => {
    const el = stageRef.current;
    const card = cardRef.current;
    if (!el || !card) return;
    const x = e.clientX;
    const y = e.clientY;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const px = (x - rect.left) / rect.width - 0.5;
      const py = (y - rect.top) / rect.height - 0.5;
      card.style.transform = `rotateX(${(-py * 16).toFixed(2)}deg) rotateY(${(px * 22).toFixed(2)}deg)`;
    });
  };

  const onLeave = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (cardRef.current) {
      cardRef.current.style.transform = 'rotateX(4deg) rotateY(-6deg)';
    }
  };

  const arcD = 'M 104 58 Q 274 -8 442 58';

  return (
    <div
      ref={stageRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`group perspective-1200 relative select-none ${compact ? 'w-full max-w-[440px]' : 'w-full max-w-[560px]'} ${className}`}
    >
      {/* Interactive 3D Stage Card — harmonized NORA linen / Leafora forest surface */}
      <div
        ref={cardRef}
        className="logo-stage-card preserve-3d relative rounded-[20px] border p-5 sm:p-8 shadow-[0_24px_60px_-28px_var(--shadow-tint)]"
        style={{
          transform: 'rotateX(4deg) rotateY(-6deg)',
          willChange: 'transform',
          transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.24s ease-out, border-color 0.24s ease-out, box-shadow 0.24s ease-out',
          backgroundColor: isDark
            ? (isSeller ? '#2D0F18' : '#162620')
            : (isSeller ? '#FFFFFF' : '#FAF7F2'),
          borderColor: 'var(--color-border)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[var(--color-accent-light)]/60 to-transparent"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 bottom-5 h-10 w-3/4 -translate-x-1/2 rounded-full blur-2xl opacity-35 transition-colors duration-300"
          style={{ background: glowColor }}
        />

        {/* Animated H2 Logo SVG — wide 540px viewBox guarantees crisp zero-overlap spacing */}
        <svg
          key={replayKey}
          viewBox="30 0 490 246"
          className="logo-smooth-colors relative z-10 w-full h-auto overflow-visible"
          role="img"
          aria-label="U-decide animated logo"
        >
          <defs>
            <path id={arcPathId} d={arcD} fill="none" />
            <filter id={`ball-glow-${uid}`} x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id={`ball-3d-${uid}`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FCEEF2" />
              <stop offset="48%" stopColor="#B44C6B" />
              <stop offset="100%" stopColor="#4A0E22" />
            </radialGradient>
            <clipPath id={`decid-reveal-${uid}`}>
              <rect className="logo3d-clip-rect" x="190" y="60" width="0" height="125" rx="6" />
            </clipPath>
          </defs>

          {/* Soft floor shadow ellipses */}
          <ellipse className="logo3d-shadow-u" cx="104" cy="176" rx="30" ry="6" fill="currentColor" opacity="0.12" />
          <ellipse className="logo3d-shadow-e" cx="442" cy="176" rx="32" ry="6" fill="currentColor" opacity="0.12" />

          {/* Dotted negotiation arc */}
          <path
            d={arcD}
            fill="none"
            stroke={dotArcColor}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeDasharray="1 14"
            className="logo3d-dotted-arc"
          />

          {/* Center accent dot on peak of arc */}
          <circle cx="273" cy="25" r="4.5" fill={dotArcColor} className="logo3d-peak-dot" />

          {/* Continuously traveling 3D beige parcel with red tape along the dotted arc */}
          <g className="logo3d-ball-wrap">
            <g>
              <animateMotion
                dur="3.6s"
                begin="2.35s"
                repeatCount="indefinite"
                keyPoints="0;1;0"
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.42 0 0.25 1; 0.42 0 0.25 1"
                path={arcD}
              />
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-8;8;-8"
                dur="3.6s"
                begin="2.35s"
                repeatCount="indefinite"
              />
              {/* Soft drop shadow below parcel */}
              <ellipse cx="0" cy="15" rx="12" ry="3.2" fill="rgba(8,46,50,0.22)" />
              {/* Isometric 3D beige cardboard box */}
              {/* Top face */}
              <polygon points="0,-13 13,-6.5 0,0 -13,-6.5" fill="#F0DAB8" stroke="#A67E50" strokeWidth="0.8" strokeLinejoin="round" />
              {/* Left face */}
              <polygon points="-13,-6.5 0,0 0,13 -13,6.5" fill="#D9B68A" stroke="#A67E50" strokeWidth="0.8" strokeLinejoin="round" />
              {/* Right face */}
              <polygon points="0,0 13,-6.5 13,6.5 0,13" fill="#C49A6C" stroke="#A67E50" strokeWidth="0.8" strokeLinejoin="round" />
              {/* Crisp red packing tape wrapping top + both front edges */}
              {/* Tape strip across top (left-front to right-back) */}
              <polygon points="-8,-10.5 -4,-12.5 8,-6.5 4,-4.5" fill="#EF4444" />
              {/* Tape strip across top (right-front to left-back) */}
              <polygon points="8,-10.5 4,-12.5 -8,-6.5 -4,-4.5" fill="#DC2626" />
              {/* Center tape strip running down left face */}
              <polygon points="-8,-4 -4,-2 -4,11 -8,9" fill="#DC2626" />
              {/* Center tape strip running down right face */}
              <polygon points="4,-2 8,-4 8,9 4,11" fill="#B91C1C" />
              {/* Subtle top highlight */}
              <line x1="-1" y1="-12" x2="10" y2="-6.5" stroke="#FFF7EB" strokeWidth="0.8" opacity="0.7" />
            </g>
          </g>

          {/* Initial center divider line pushed aside by `u` */}
          <rect
            className="logo3d-divider-line"
            x="269"
            y="84"
            width="8"
            height="86"
            rx="4"
            fill={dashColor}
          />

          {/* "decid" wordmark — mathematically locked to x=196..396 (zero overlap with e!) */}
          <g clipPath={`url(#decid-reveal-${uid})`}>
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
          </g>

          {/* `-` Hyphen dash settled into place */}
          <rect
            className="logo3d-hyphen"
            x="148"
            y="130"
            width="34"
            height="9"
            rx="4.5"
            fill={dashColor}
          />

          {/* `u` character (Cormorant Garamond serif body + mascot head & waving hand) */}
          <g className="logo3d-u">
            <g className="logo3d-bob-u">
              <circle cx="104" cy="68" r="18" fill={uHeadColor} />
              <circle cx="111" cy="63" r="3" fill={uEyeColor} />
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
          </g>

          {/* `e` character (Cormorant Garamond serif body + mascot head & waving hand, clear gap after "decid"!) */}
          <g className="logo3d-e">
            <g className="logo3d-bob-e">
              <circle cx="440" cy="68" r="18" fill={eHeadColor} />
              <circle cx="433" cy="63" r="3" fill={eEyeColor} />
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
          </g>

          {/* Curved double-ended negotiation arrow underneath */}
          <g className="logo3d-arrow">
            <path
              d="M 104 196 Q 273 238 442 196"
              fill="none"
              stroke={arrowColor}
              strokeWidth="11"
              strokeLinecap="round"
              className="logo3d-arrow-line"
            />
            <path
              d="M 118 184 L 96 194 L 108 214"
              fill="none"
              stroke={arrowColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="logo3d-arrow-tip"
            />
            <path
              d="M 428 184 L 450 194 L 438 214"
              fill="none"
              stroke={arrowColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="logo3d-arrow-tip"
            />
          </g>
        </svg>

        {/* Subtle Replay button */}
        <button
          type="button"
          onClick={() => setReplayKey((k) => k + 1)}
          aria-label="Replay logo animation"
          title="Replay animation"
          className="absolute right-3.5 bottom-3.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/90 text-[var(--color-muted)] opacity-0 shadow-xs transition-all duration-200 hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] group-hover:opacity-100"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
