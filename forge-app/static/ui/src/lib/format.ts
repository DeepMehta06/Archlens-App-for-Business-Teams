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

export const categoryLabel: Record<string, string> = {
  technical_skills: 'Technical',
  soft_skills: 'Soft skills',
  domain_knowledge: 'Domain knowledge',
  standard_operating_procedures: 'Procedures',
  uncategorised: 'Other',
};

export const priorityLabel: Record<string, string> = { critical: 'Critical', high: 'High', medium: 'Medium', none: 'No gap', unknown: 'Unknown' };
export const priorityVariant = (p: string | undefined): 'danger' | 'caution' | 'info' | 'verified' | 'outline' =>
  p === 'critical' ? 'danger' : p === 'high' ? 'caution' : p === 'medium' ? 'info' : p === 'none' ? 'verified' : 'outline';

export const sourceLabel: Record<string, string> = {
  manager_rating: 'Manager rating',
  quiz_assessment: 'Assessment',
  skills_assessment: 'Skill assessment',
};

export const levelFor = (n: number) => (n >= 80 ? 'Expert' : n >= 60 ? 'Advanced' : n >= 40 ? 'Intermediate' : n >= 20 ? 'Basic' : 'Novice');

/** Colour for a 0-100 competency, shared by bars and the heatmap. */
export const competencyTone = (n: number | null): string =>
  n === null ? 'bg-muted text-muted-foreground' : n >= 80 ? 'bg-primary text-white' : n >= 70 ? 'bg-verified-soft text-verified' : n >= 40 ? 'bg-caution-soft text-caution' : 'bg-danger-soft text-danger';

/** "since today", "for 1 day", "for 12 days" */
export function waiting(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days < 1 ? 'since today' : `for ${days} day${days === 1 ? '' : 's'}`;
}
