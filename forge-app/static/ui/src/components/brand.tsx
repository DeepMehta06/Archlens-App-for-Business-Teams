import { useId } from 'react';

/**
 * The ArchLens mark: a keystone arch (the signed-off scope) holding a lens (the evidence check),
 * with a scan arc that circles the lens and a spark for the verified quote. Pure SVG + CSS, so it
 * costs nothing and respects reduced motion.
 */
export function ArchLensMark({ className = '', animated = true }: { className?: string; animated?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bg = `alm-bg-${uid}`;
  const sheen = `alm-sheen-${uid}`;
  return (
    <svg className={`alm ${animated ? 'alm-live' : ''} ${className}`} viewBox="0 0 48 48" role="img" aria-label="ArchLens">
      <defs>
        <linearGradient id={bg} x1="4" y1="3" x2="44" y2="45" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CFF" />
          <stop offset=".52" stopColor="#3B6BFF" />
          <stop offset="1" stopColor="#12D0E0" />
        </linearGradient>
        <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".42" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13.5" fill={`url(#${bg})`} />
      <rect x="2" y="2" width="44" height="22" rx="13.5" fill={`url(#${sheen})`} />
      <path d="M12.5 35V26.2a11.5 11.5 0 0 1 23 0V35" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21.4 14.6h5.2l-1.2-2.9h-2.8Z" fill="#fff" fillOpacity=".92" />
      <circle className="alm-scan" cx="24" cy="28" r="9.4" fill="none" stroke="#B8F4FF" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="13 46" />
      <circle className="alm-core" cx="24" cy="28" r="5.4" fill="#fff" fillOpacity=".22" stroke="#fff" strokeWidth="2.4" />
      <path d="m28.1 32.2 3.6 3.6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path className="alm-spark" d="M37.4 9.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9Z" fill="#FFE27A" />
    </svg>
  );
}
