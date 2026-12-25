export default function BrandMark({ size = 28, className = '', tone = 'auto' }) {
  // 'auto' follows active role CSS tokens (Teal for Buyer, Amber for Seller)
  const bgStart = tone === 'amber' ? '#F59E0B' : tone === 'teal' ? '#14B8A6' : 'var(--color-accent-light)';
  const bgMid = tone === 'amber' ? '#D97706' : tone === 'teal' ? '#0F766E' : 'var(--color-accent)';
  const bgEnd = tone === 'amber' ? '#9A4105' : tone === 'teal' ? '#115E59' : 'var(--color-accent-deep)';
  const spark = tone === 'amber' ? '#14B8A6' : tone === 'teal' ? '#F59E0B' : 'var(--color-mint)';
  const gradId = `udecide-grad-${tone}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={bgStart} />
          <stop offset="55%" stopColor={bgMid} />
          <stop offset="100%" stopColor={bgEnd} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill={`url(#${gradId})`} />
      <path
        d="M12.5 13V21.5C12.5 25.9183 15.8579 29.5 20 29.5C24.1421 29.5 27.5 25.9183 27.5 21.5V16.5"
        stroke="#FFFEFB"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <circle cx="27.5" cy="11.5" r="3.4" fill={spark} stroke="#FFFEFB" strokeWidth="1.4" />
    </svg>
  );
}
