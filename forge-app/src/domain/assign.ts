/**
 * "Who can do this?" from recorded evidence only. A skill nobody has been rated or assessed on
 * is reported as unknown, never as zero, and no person is recommended on an unknown.
 */
import type { TeamAnalytics } from '../remote/clients';

export interface RankedPerson {
  accountId: string;
  displayName: string;
  level: number;
}

export interface SkillMatch {
  requested: string;
  matchedSkill: string | null;
  ranking: RankedPerson[];
  unknownPeople: string[];
  proficientCount: number;
  singlePointOfFailure: boolean;
}

export interface AssigneeSuggestion {
  threshold: number;
  skills: SkillMatch[];
  recommendation: { accountId: string; displayName: string; proficientIn: string[]; averageLevel: number } | null;
  caveats: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function findSkill(heatmap: TeamAnalytics['heatmap'], requested: string) {
  const want = norm(requested);
  if (!want) return undefined;
  return (
    heatmap.find((h) => norm(h.name) === want) ??
    heatmap.find((h) => want.length >= 4 && (norm(h.name).includes(want) || (norm(h.name).length >= 4 && want.includes(norm(h.name)))))
  );
}

export function suggestAssignees(analytics: TeamAnalytics, requested: string[]): AssigneeSuggestion {
  const threshold = analytics.gap_threshold;
  const names = new Map(analytics.members.map((m) => [m.account_id, m.display_name]));
  const caveats: string[] = [];
  const skills: SkillMatch[] = requested.map((request) => {
    const row = findSkill(analytics.heatmap, request);
    if (!row) {
      caveats.push(`No one has been rated or assessed on "${request}", so its level is unknown for everyone.`);
      return { requested: request, matchedSkill: null, ranking: [], unknownPeople: [...names.values()], proficientCount: 0, singlePointOfFailure: false };
    }
    const ranking = [...names.entries()]
      .flatMap(([accountId, displayName]) => {
        const level = row.cells[accountId];
        return typeof level === 'number' ? [{ accountId, displayName, level }] : [];
      })
      .sort((a, b) => b.level - a.level);
    const proficientCount = ranking.filter((r) => r.level >= threshold).length;
    return {
      requested: request,
      matchedSkill: row.name,
      ranking,
      unknownPeople: [...names.entries()].filter(([id]) => typeof row.cells[id] !== 'number').map(([, n]) => n),
      proficientCount,
      singlePointOfFailure: proficientCount === 1,
    };
  });

  const matched = skills.filter((s) => s.matchedSkill);
  const people = new Map<string, { displayName: string; proficientIn: string[]; levels: number[] }>();
  for (const s of matched) {
    for (const r of s.ranking) {
      const entry = people.get(r.accountId) ?? { displayName: r.displayName, proficientIn: [], levels: [] };
      entry.levels.push(r.level);
      if (r.level >= threshold) entry.proficientIn.push(s.matchedSkill as string);
      people.set(r.accountId, entry);
    }
  }
  const ranked = [...people.entries()]
    .filter(([, v]) => v.proficientIn.length > 0)
    .map(([accountId, v]) => ({ accountId, displayName: v.displayName, proficientIn: v.proficientIn, averageLevel: Math.round(v.levels.reduce((a, b) => a + b, 0) / v.levels.length) }))
    .sort((a, b) => b.proficientIn.length - a.proficientIn.length || b.averageLevel - a.averageLevel);

  if (!ranked.length && matched.length) caveats.push(`Nobody is proficient (${threshold}+) in the skills that have evidence. Consider training or an outside specialist.`);
  const top = ranked[0] ?? null;
  if (top) {
    const covered = top.proficientIn.length;
    if (covered < matched.length) caveats.push(`${top.displayName} is proficient in ${covered} of ${matched.length} matched skills; the rest need someone else or training.`);
    const sole = skills.filter((s) => s.singlePointOfFailure && s.ranking[0]?.accountId === top.accountId);
    if (sole.length) caveats.push(`${top.displayName} is the only proficient person for ${sole.map((s) => s.matchedSkill).join(', ')}: if they are away the team has no cover.`);
  }
  return { threshold, skills, recommendation: top, caveats };
}
