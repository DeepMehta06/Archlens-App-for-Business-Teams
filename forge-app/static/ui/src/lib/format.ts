import type { Valued } from '../../../../src/domain/provenance';

export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export function valueText<T>(v: Valued<T> | undefined, suffix = ''): string {
  if (!v || v.value === null || v.value === undefined) return 'Unknown';
  if (typeof v.value === 'number') return `${Number.isInteger(v.value) ? v.value : v.value.toFixed(1)}${suffix}`;
  if (typeof v.value === 'boolean') return v.value ? 'Yes' : 'No';
  return `${v.value}${suffix}`;
}

export const pct = (v: Valued<number> | undefined) => (!v || v.value === null ? 'Unknown' : `${Math.round(v.value * 100)}%`);

export const skillStatusLabel: Record<string, string> = {
  covered: 'Covered',
  below_target: 'Below target',
  gap: 'Gap',
  missing: 'Missing',
  unassessed: 'Not assessed',
};

export const skillStatusVariant = (s: string): 'verified' | 'caution' | 'danger' | 'outline' =>
  s === 'covered' ? 'verified' : s === 'below_target' ? 'caution' : s === 'gap' || s === 'missing' ? 'danger' : 'outline';

export const changeTypeLabel: Record<string, string> = { addition: 'New requirement', modification: 'Modification', ambiguous: 'Needs clarification', unchanged: 'Already in scope' };
export const changeTypeVariant = (t: string): 'info' | 'caution' | 'danger' | 'verified' | 'outline' =>
  t === 'addition' ? 'info' : t === 'modification' ? 'caution' : t === 'ambiguous' ? 'danger' : t === 'unchanged' ? 'verified' : 'outline';
