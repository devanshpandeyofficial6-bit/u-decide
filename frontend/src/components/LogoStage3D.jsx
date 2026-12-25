import { useState, useRef, useId } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * Choreographed 3D U-decide Logo Stage:
 *  1) `u` jumps in from the left of the center line; `e` jumps in from the right.
 *  2) `u` pushes the line sideways into the `-` dash position, unveiling `decid`
 *     and sweeping out the double-headed negotiation arrow underneath.
 *  3) The glowing offer ball continuously glides along the exact dotted arc from `u` to `e`
 *     (using SVG animateMotion) while the characters subtly bob in anticipation.
 *
 * Matches the locked H2 logo suite & automatically adapts to Buyer/Seller + Light/Dark.
 */
export default function LogoStage3D({ className = '', compact = false }) {
  const { activeTheme, isDark } = useAuth();
  const [replayKey, setReplayKey] = useState(0);
  const [tilt, setTilt] = useState({ rx: 4, ry: -6 });
  const stageRef = useRef(null);
  const uid = useId().replace(/:/g, '');
  const arcPathId = `ud-arc-${uid}`;

  const isSeller = activeTheme === 'seller';

  // Exact locked H2 color system (Buyer vs Seller, Light vs Dark)
  const wordColor = isDark ? '#EEF6F6' : isSeller ? '#082E32' : '#0D5C63';
  const uBodyColor = isDark ? '#EEF6F6' : isSeller ? '#0D5C63' : '#082E32';
  const uHeadColor = isDark ? '#3BB8A1' : isSeller ? '#0D5C63' : '#082E32';
  const uSmileColor = isSeller ? '#3BB8A1' : '#E89A2D';
  const uHandColor = isSeller ? '#3BB8A1' : '#E89A2D';

  const eBodyColor = isSeller ? (isDark ? '#F3B353' : '#9C5604') : isDark ? '#53CBB5' : '#0D5C63';
  const eHeadColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const eSmileColor = '#082E32';
  const eHandColor = isSeller ? '#3BB8A1' : '#E89A2D';

  const dashColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const arrowColor = isSeller ? '#F3B353' : '#E89A2D';
  const dotArcColor = isSeller ? '#E89A2D' : '#3BB8A1';
  const ballColor = '#E89A2D';
  const ballGlow = 'rgba(232,154,45,0.65)';

  const onMove = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 16, ry: px * 22 });
  };

  const onLeave = () => setTilt({ rx: 4, ry: -6 });

  const arcD = 'M 106 58 Q 258 -6 406 58';

  return (
    <div
      ref={stageRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`group perspective-1200 relative select-none ${compact ? 'w-full max-w-[420px]' : 'w-full max-w-[540px]'} ${className}`}
    >
      {/* Interactive 3D Stage Card — blends seamlessly in Light & Dark modes */}
      <div
        className="preserve-3d relative rounded-[2rem] border p-5 sm:p-8 shadow-[0_28px_70px_-24px_var(--shadow-tint)] backdrop-blur-xl transition-all duration-300 ease-out"
        style={{
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          backgroundColor: isDark
            ? (isSeller ? 'rgba(31, 24, 13, 0.88)' : 'rgba(8, 46, 50, 0.88)')
            : 'rgba(255, 254, 251, 0.90)',
          borderColor: isDark
            ? (isSeller ? 'rgba(243, 179, 83, 0.25)' : 'rgba(59, 184, 161, 0.28)')
            : 'var(--color-border)',
        }}
      >
        {/* Subtle top rim highlight for 3D depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[var(--color-accent-light)]/60 to-transparent"
        />

        {/* Ground ambient glow underneath logo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 bottom-5 h-10 w-3/4 -translate-x-1/2 rounded-full blur-2xl opacity-35 transition-colors duration-500"
          style={{ background: isSeller ? '#E89A2D' : '#3BB8A1' }}
        />

        {/* Animated H2 Logo SVG */}
        <svg
          key={replayKey}
          viewBox="0 0 510 245"
          className="relative z-10 w-full h-auto overflow-visible"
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
              <stop offset="0%" stopColor="#FFF7E6" />
              <stop offset="48%" stopColor="#F3B353" />
              <stop offset="100%" stopColor="#9C5604" />
            </radialGradient>
            <clipPath id={`decid-reveal-${uid}`}>
              <rect className="logo3d-clip-rect" x="192" y="60" width="0" height="120" rx="6" />
            </clipPath>
          </defs>

          {/* Soft floor shadow ellipses */}
          <ellipse className="logo3d-shadow-u" cx="104" cy="176" rx="30" ry="6" fill="currentColor" opacity="0.12" />
          <ellipse className="logo3d-shadow-e" cx="404" cy="176" rx="32" ry="6" fill="currentColor" opacity="0.12" />

          {/* ── Dotted negotiation arc ─────────────────────────────────── */}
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
          <circle
            cx="256"
            cy="26"
            r="6.2"
            fill={ballColor}
            className="logo3d-peak-dot"
          />

          {/* ── Continuously traveling 3D ball from u → e along dotted path ── */}
          <g className="logo3d-ball-wrap" filter={`url(#ball-glow-${uid})`}>
            <circle r="8.2" fill={`url(#ball-3d-${uid})`}>
              <animateMotion
                dur="3.4s"
                begin="2.35s"
                repeatCount="indefinite"
                keyPoints="0;1;0"
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.42 0 0.25 1; 0.42 0 0.25 1"
                path={arcD}
              />
            </circle>
            {/* Outer subtle energy ring */}
            <circle r="11" fill="none" stroke={ballColor} strokeWidth="1.5" opacity="0.45">
              <animateMotion
                dur="3.4s"
                begin="2.35s"
                repeatCount="indefinite"
                keyPoints="0;1;0"
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.42 0 0.25 1; 0.42 0 0.25 1"
                path={arcD}
              />
              <animate attributeName="r" values="8.5;14;8.5" dur="1.7s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.55;0;0.55" dur="1.7s" repeatCount="indefinite" />
            </circle>
          </g>

          {/* ── Initial center divider line pushed aside by `u` ────────── */}
          <rect
            className="logo3d-divider-line"
            x="251"
            y="84"
            width="8"
            height="86"
            rx="4"
            fill={dashColor}
          />

          {/* ── "decid" wordmark revealed as `u` pushes the line ───────── */}
          <g clipPath={`url(#decid-reveal-${uid})`}>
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
          </g>

          {/* ── `-` Hyphen dash settled into place ─────────────────────── */}
          <rect
            className="logo3d-hyphen"
            x="146"
            y="128"
            width="42"
            height="13"
            rx="6.5"
            fill={dashColor}
          />

          {/* ── `u` character (jumps in from left, pushes line, bobs) ──── */}
          <g className="logo3d-u">
            <g className="logo3d-bob-u">
              {/* Head */}
              <circle cx="104" cy="70" r="18" fill={uHeadColor} />
              <circle cx="111" cy="65" r="3" fill={isDark ? '#082E32' : '#FFFEFB'} />
              <path d="M 99 74 Q 106 81 114 73" fill="none" stroke={uSmileColor} strokeWidth="2.8" strokeLinecap="round" />
              {/* Body (bold rounded `u`) */}
              <path
                d="M 80 98 V 134 C 80 156 91 168 106 168 C 121 168 131 156 131 134 V 98"
                fill="none"
                stroke={uBodyColor}
                strokeWidth="22"
                strokeLinecap="round"
              />
              {/* Floating waving hand dot */}
              <circle cx="137" cy="96" r="6.5" fill={uHandColor} />
            </g>
          </g>

          {/* ── `e` character (jumps in from right, catches ball, bobs) ── */}
          <g className="logo3d-e">
            <g className="logo3d-bob-e">
              {/* Head */}
              <circle cx="406" cy="70" r="18" fill={eHeadColor} />
              <circle cx="399" cy="65" r="3" fill="#082E32" />
              <path d="M 396 73 Q 403 80 411 73" fill="none" stroke={eSmileColor} strokeWidth="2.8" strokeLinecap="round" />
              {/* Body (bold geometric `e`) */}
              <path
                d="M 378 132 H 433 C 433 108 421 96 404 96 C 385 96 373 111 373 132 C 373 153 386 167 407 167 C 419 167 427 163 433 156"
                fill="none"
                stroke={eBodyColor}
                strokeWidth="19"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Floating hand dot */}
              <circle cx="368" cy="108" r="6" fill={eHandColor} />
            </g>
          </g>

          {/* ── Curved double-ended negotiation arrow underneath ───────── */}
          <g className="logo3d-arrow">
            <path
              d="M 104 196 Q 256 238 408 196"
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
              d="M 394 184 L 416 194 L 404 214"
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

        {/* Hidden glow helper reference keeps color reactive */}
        <span className="sr-only" data-glow={ballGlow} />
      </div>
    </div>
  );
}
