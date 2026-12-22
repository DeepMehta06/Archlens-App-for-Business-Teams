/**
 * What happens after an analysis: who still owes an answer, the message of open questions,
 * who could cover a single point of failure, and which skill evidence has gone old.
 * Everything here is assembled from recorded data; no model is involved.
 */
import type { DecisionRecord } from '../app/records';
import type { Question, TeamAnalytics, TeamMemberRecord } from '../remote/clients';

export const STALE_AFTER_DAYS = 180;
const DAY_MS = 86_400_000;

export const latestConfirmation = (d: DecisionRecord) => d.confirmations?.at(-1) ?? null;

/** Approved decisions the client has not confirmed. A later decision on the same analysis replaces an earlier one. */
export function awaitingClient(decisions: DecisionRecord[]): DecisionRecord[] {
  const latest = new Map<string, DecisionRecord>();
  for (const d of decisions) {
    const seen = latest.get(d.analysisId);
    if (!seen || d.decidedAt > seen.decidedAt) latest.set(d.analysisId, d);
  }
  return [...latest.values()].filter((d) => d.outcome === 'approved' && !latestConfirmation(d)).sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
}

export function questionMessage(questions: Pick<Question, 'question' | 'priority'>[]): string {
  const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const ordered = [...questions].sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
  return ['Hi, before we lock the scope, could you confirm these points?', '', ...ordered.map((q, i) => `${i + 1}. ${q.question.trim()}`), '', 'Thank you.'].join('\n');
}

export interface Holder {
  accountId: string;
  displayName: string;
  level: number;
}

export interface BackupPlan {
  skill: string;
  category: string;
  holder: Holder;
  candidate: Holder | null;
  notAssessed: string[];
}

/**
 * For each skill only one person holds, the colleague with the highest recorded level below the
 * threshold. A person with no evidence is never proposed; they are listed as not assessed.
 */
export function backupPlans(analytics: TeamAnalytics): BackupPlan[] {
  return analytics.critical_gaps.flatMap((gap) => {
    if (gap.kind !== 'single_point_of_failure') return [];
    const row = analytics.heatmap.find((h) => h.name === gap.skill && h.category === gap.category);
    if (!row) return [];
    const rated: Holder[] = [];
    const notAssessed: string[] = [];
    for (const m of analytics.members) {
      const level = row.cells[m.account_id];
      if (typeof level === 'number') rated.push({ accountId: m.account_id, displayName: m.display_name, level });
      else notAssessed.push(m.display_name);
    }
    rated.sort((a, b) => b.level - a.level || a.displayName.localeCompare(b.displayName));
    const holder = rated.find((r) => r.level >= analytics.gap_threshold);
    if (!holder) return [];
    return [{ skill: gap.skill, category: gap.category, holder, candidate: rated.find((r) => r.level < analytics.gap_threshold) ?? null, notAssessed }];
  });
}

export interface StaleEvidence {
  accountId: string;
  skillName: string;
  updatedAt: string;
}

const skillKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** A person's skill is stale when even its newest rating or assessment is older than the limit. */
export function staleEvidence(members: TeamMemberRecord[], now: Date): StaleEvidence[] {
  return members.flatMap((member) => {
    const newest = new Map<string, StaleEvidence>();
    for (const s of member.skills) {
      if (!s.updated_at) continue;
      const seen = newest.get(skillKey(s.skill_name));
      if (!seen || Date.parse(s.updated_at) > Date.parse(seen.updatedAt)) {
        newest.set(skillKey(s.skill_name), { accountId: member.account_id, skillName: s.skill_name, updatedAt: s.updated_at });
      }
    }
    return [...newest.values()].filter((e) => now.getTime() - Date.parse(e.updatedAt) > STALE_AFTER_DAYS * DAY_MS);
  });
}
