/** The ArchLens logo. The mark is the vector trace of the supplied artwork; the wordmark is cut from it. */
import logo from '@/assets/archlens-logo.png';

export function ArchLensMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="197 155 356 356" fill="none" strokeLinecap="round" role="img" aria-label="ArchLens">
      <path d="M280 450.5H222Q206 450.5 215 437.5L364 221Q375.5 206 387 221L536 437.5Q545 450.5 529 450.5H474" stroke="#C5C2DA" strokeWidth="27" strokeLinejoin="round" />
      <path d="M321 374V357Q321 346 332 346H349M405 346H422Q433 346 433 357V374M433 423V440Q433 451 422 451H405M349 451H332Q321 451 321 440V423" stroke="#9F94E7" strokeWidth="16" />
      <circle cx="376" cy="398.5" r="28" fill="#9F94E7" />
    </svg>
  );
}

export function ArchLensLogo({ className = '' }: { className?: string }) {
  return <img src={logo} alt="ArchLens" className={className} width={1100} height={190} />;
}
