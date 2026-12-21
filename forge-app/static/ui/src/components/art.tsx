/** Empty-state illustration: a lens floating over three stacked evidence cards, with a slow orbit. */
export function EmptyArt({ className = '' }: { className?: string }) {
  return (
    <svg className={`empty-art ${className}`} viewBox="0 0 160 120" aria-hidden="true">
      <defs>
        <linearGradient id="ea-a" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8B5CFF" />
          <stop offset="1" stopColor="#12D0E0" />
        </linearGradient>
        <linearGradient id="ea-b" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#EDE9FF" />
          <stop offset="1" stopColor="#E0F7FF" />
        </linearGradient>
      </defs>
      <ellipse className="ea-shadow" cx="80" cy="108" rx="40" ry="5" fill="#6D4CFF" opacity=".12" />
      <g className="ea-cards">
        <rect x="34" y="66" width="92" height="22" rx="8" fill="url(#ea-b)" stroke="#D9D2FF" />
        <rect x="42" y="73" width="38" height="4" rx="2" fill="#B9ADFF" />
        <rect x="42" y="80" width="56" height="3" rx="1.5" fill="#D9D2FF" />
        <rect x="26" y="48" width="108" height="22" rx="8" fill="#fff" stroke="#E4E0FF" />
        <rect x="34" y="55" width="44" height="4" rx="2" fill="#8B5CFF" opacity=".55" />
        <rect x="34" y="62" width="70" height="3" rx="1.5" fill="#E4E0FF" />
        <circle cx="120" cy="59" r="5" fill="#12D0A0" />
        <path d="m117.6 59 1.6 1.7 3-3.2" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="ea-lens">
        <circle cx="80" cy="34" r="19" fill="#fff" fillOpacity=".72" stroke="url(#ea-a)" strokeWidth="5" />
        <path d="M71 28a11 11 0 0 1 9-5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".9" />
        <path d="m94 48 12 12" stroke="url(#ea-a)" strokeWidth="6" strokeLinecap="round" />
      </g>
      <circle className="ea-orbit" cx="80" cy="34" r="29" fill="none" stroke="#B8A9FF" strokeWidth="1.2" strokeDasharray="3 7" />
      <path className="ea-spark" d="M128 22l1.6 4.2 4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2-4.2-1.6 4.2-1.6Z" fill="#FFB020" />
      <circle className="ea-dot" cx="30" cy="30" r="3" fill="#FF5C9D" />
    </svg>
  );
}
