/**
 * Every number the product shows carries where it came from:
 * measured (read from Jira, ArchLens or AdiVirtus), calculated (derived by a documented rule
 * from measured values), assumption (entered by a user), or unknown (not enough data).
 */
export type ValueKind = 'measured' | 'calculated' | 'assumption' | 'unknown';

export interface Valued<T> {
  value: T | null;
  kind: ValueKind;
  source: string;
  trace: string[];
  note?: string;
}

export const measured = <T>(value: T, source: string, trace: string[] = []): Valued<T> => ({
  value,
  kind: 'measured',
  source,
  trace,
});

export const calculated = <T>(value: T, source: string, trace: string[], note?: string): Valued<T> => ({
  value,
  kind: 'calculated',
  source,
  trace,
  ...(note ? { note } : {}),
});

export const assumed = <T>(value: T, source: string, trace: string[] = []): Valued<T> => ({
  value,
  kind: 'assumption',
  source,
  trace,
});

export const unknown = <T>(source: string, note: string, trace: string[] = []): Valued<T> => ({
  value: null,
  kind: 'unknown',
  source,
  trace,
  note,
});

/** A calculation is only as certain as its least certain input. */
export function combinedKind(kinds: ValueKind[]): ValueKind {
  if (kinds.includes('unknown')) return 'unknown';
  if (kinds.includes('assumption')) return 'assumption';
  if (kinds.includes('calculated')) return 'calculated';
  return 'measured';
}
