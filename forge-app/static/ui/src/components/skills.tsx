import { competencyTone } from '@/lib/format';

/** A 0-100 bar with an optional marker for the level the work requires. */
export function CompetencyBar({ value, required, label }: { value: number | null; required?: number; label?: string }) {
  const tone = value === null ? 'bg-muted-foreground/30' : value >= (required ?? 70) ? 'bg-verified' : value >= 40 ? 'bg-caution' : 'bg-danger';
  return (
    <div
      className="competency-track relative h-2.5 w-full overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={label ?? (value === null ? 'Not assessed' : `${value} out of 100${required !== undefined ? `, required ${required}` : ''}`)}
    >
      {value !== null && <div className={`h-full rounded-full transition-[width] duration-700 ease-out ${tone}`} style={{ width: `${Math.min(100, value)}%` }} />}
      {required !== undefined && <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${Math.min(100, required)}%` }} title={`Required: ${required}`} />}
    </div>
  );
}

export function Cell({ value }: { value: number | null }) {
  return (
    <span className={`inline-flex min-w-9 justify-center rounded px-1.5 py-0.5 text-xs font-medium ${competencyTone(value)}`} title={value === null ? 'Not assessed' : `${value}/100`}>
      {value === null ? '–' : value}
    </span>
  );
}
