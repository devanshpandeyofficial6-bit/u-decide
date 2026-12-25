export default function BrandMark({ size = 28, className = '' }) {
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
        <linearGradient id="udecide-teal" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14B8A6" />
          <stop offset="55%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#115E59" />
        </linearGradient>
        <linearGradient id="udecide-amber" x1="22" y1="6" x2="35" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#udecide-teal)" />
      {/* Stylized "U" handshake/check arc */}
      <path
        d="M12.5 13V21.5C12.5 25.9183 15.8579 29.5 20 29.5C24.1421 29.5 27.5 25.9183 27.5 21.5V16.5"
        stroke="#FFFEFB"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Warm amber "decision spark" dot at the top-right */}
      <circle cx="27.5" cy="11.5" r="3.4" fill="url(#udecide-amber)" stroke="#CCFBF1" strokeWidth="1.4" />
    </svg>
  );
}
