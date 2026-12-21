/**
 * What-If simulator: four decision plans evaluated against the same impact assessment and the
 * same user assumptions. Each metric records its kind (measured / calculated / assumption /
 * unknown) and the inputs it was derived from, so every number can be traced back.
 *
 * A: accept and add resources   B: accept, defer baseline work to Phase 2
 * C: accept in milestones        D: defer the change
 */
import { assumed, calculated, combinedKind, unknown, type Valued } from './provenance';
import type { Assumptions, ImpactAssessment, Risk } from './impact';
import type { CoverageSkill, SkillStatus } from './types';

export type ScenarioId = 'A' | 'B' | 'C' | 'D';

export interface SkillOutcome {
  skill: string;
  skillKey: string;
  baseline: SkillStatus;
  outcome: SkillStatus;
  reason: string;
}

export interface Milestone {
  name: string;
  findingIds: string[];
  weeks: Valued<number>;
  blockedBySkills: string[];
}

export interface Scenario {
  id: ScenarioId;
  name: string;
  summary: string;
  scope: { included: string[]; deferredChanges: string[]; deferredBaseline: string[] };
  skills: {
    outcomes: SkillOutcome[];
    covered: Valued<number>;
    uncovered: Valued<number>;
    unknown: Valued<number>;
  };
  timeline: { effortDays: Valued<number>; capacityDaysPerWeek: Valued<number>; weeks: Valued<number>; withinTarget: Valued<boolean> };
  milestones: Milestone[];
  risks: Risk[];
  affectedIssues: string[];
  dependencies: string[];
  trace: string[];
}

export interface Recommendation {
  scenarioId: ScenarioId;
  reasons: string[];
  basis: 'rule-based';
}

const UNCOVERED: SkillStatus[] = ['gap', 'missing', 'below_target'];

function applyOverride(skill: CoverageSkill, assumptions: Assumptions): SkillOutcome {
  const override = assumptions.skillOverrides?.[skill.skill_key];
  if (override === undefined) {
    return { skill: skill.name, skillKey: skill.skill_key, baseline: skill.status, outcome: skill.status, reason: 'as assessed' };
  }
  const outcome: SkillStatus = override >= skill.required_level ? 'covered' : override >= 70 ? 'below_target' : override >= 20 ? 'gap' : 'missing';
  return {
    skill: skill.name,
    skillKey: skill.skill_key,
    baseline: skill.status,
    outcome,
    reason: `assumed team competency ${override}/100 (required ${skill.required_level})`,
  };
}

function skillOutcomes(impact: ImpactAssessment, assumptions: Assumptions, included: Set<string>, withSpecialists: boolean): SkillOutcome[] {
  const specialists = new Set((assumptions.specialistSkills ?? []).map((s) => s.toLowerCase()));
  return impact.skills.items
    .filter((s) => s.required_by.some((fid) => included.has(fid)))
    .map((skill) => {
      const base = applyOverride(skill, assumptions);
      if (withSpecialists && (UNCOVERED.includes(base.outcome) || base.outcome === 'unassessed') && (specialists.has(skill.skill_key.toLowerCase()) || specialists.has(skill.name.toLowerCase()))) {
        return { ...base, outcome: 'covered', reason: 'assumed covered by an added specialist' };
      }
      return base;
    });
}

function countSkills(outcomes: SkillOutcome[], trace: string[]): Scenario['skills'] {
  const kind = outcomes.some((o) => o.reason !== 'as assessed') ? 'assumption' : 'calculated';
  const make = (n: number) => (kind === 'assumption' ? assumed(n, 'simulated skill outcomes', trace) : calculated(n, 'AdiVirtus coverage', trace));
  return {
    outcomes,
    covered: make(outcomes.filter((o) => o.outcome === 'covered').length),
    uncovered: make(outcomes.filter((o) => UNCOVERED.includes(o.outcome)).length),
    unknown: make(outcomes.filter((o) => o.outcome === 'unassessed').length),
  };
}

function effortFor(findingIds: string[], assumptions: Assumptions, adjustment = 0, adjustmentTrace: string[] = []): Valued<number> {
  if (!findingIds.length) return calculated(Math.max(0, adjustment), 'no changes included', adjustmentTrace);
  const missing = findingIds.filter((fid) => assumptions.effortDays?.[fid] === undefined);
  if (missing.length) return unknown('user assumptions', `Enter estimated effort for ${missing.join(', ')}.`);
  const total = findingIds.reduce((sum, fid) => sum + (assumptions.effortDays?.[fid] ?? 0), 0) + adjustment;
  return assumed(Math.max(0, total), 'user-entered effort', [...findingIds.map((fid) => `${fid}=${assumptions.effortDays?.[fid]}d`), ...adjustmentTrace]);
}

function timeline(effort: Valued<number>, capacityPerWeek: number | undefined, capacityTrace: string[], targetWeeks?: number): Scenario['timeline'] {
  const capacity: Valued<number> =
    capacityPerWeek && capacityPerWeek > 0
      ? assumed(capacityPerWeek, 'user-entered capacity', capacityTrace)
      : unknown('user assumptions', 'Enter team capacity (person-days per week).');
  const weeks: Valued<number> =
    effort.value !== null && capacity.value !== null
      ? {
          value: Math.round((effort.value / capacity.value) * 10) / 10,
          kind: combinedKind([effort.kind, capacity.kind]) === 'measured' ? 'calculated' : combinedKind([effort.kind, capacity.kind]),
          source: 'effort / capacity',
          trace: [...effort.trace, ...capacity.trace],
          note: 'Calculated from assumptions; not a forecast.',
        }
      : unknown('effort / capacity', 'Needs effort and capacity assumptions.');
  const withinTarget: Valued<boolean> =
    weeks.value !== null && targetWeeks
      ? { value: weeks.value <= targetWeeks, kind: weeks.kind, source: `weeks <= target ${targetWeeks}`, trace: [...weeks.trace, `target=${targetWeeks}w`] }
      : unknown('target', targetWeeks ? 'Timeline unknown.' : 'No target timeline entered.');
  return { effortDays: effort, capacityDaysPerWeek: capacity, weeks, withinTarget };
}

function risksFor(impact: ImpactAssessment, included: Set<string>, outcomes: SkillOutcome[]): Risk[] {
  const resolved = new Set(outcomes.filter((o) => o.outcome === 'covered').map((o) => `S-${o.skillKey}-R2`));
  const resolvedUnknown = new Set(outcomes.filter((o) => o.outcome !== 'unassessed').map((o) => `S-${o.skillKey}-R3`));
  return impact.risks.filter((risk) => {
    if (resolved.has(risk.id) || resolvedUnknown.has(risk.id)) return false;
    if (!risk.findingIds.length) return included.size > 0;
    return risk.findingIds.some((fid) => included.has(fid));
  });
}

function affected(impact: ImpactAssessment, included: Set<string>): string[] {
  return [...new Set(impact.changes.filter((c) => included.has(c.findingId)).flatMap((c) => c.affectedIssues.map((i) => i.key)))];
}

function dependencyRefs(impact: ImpactAssessment, included: Set<string>): string[] {
  const keys = new Set(affected(impact, included));
  return impact.dependencies
    .filter((d) => (d.kind === 'jira_link' ? d.refs.some((r) => keys.has(r)) : d.refs.some((r) => included.has(r))))
    .map((d) => d.detail);
}

export function simulate(impact: ImpactAssessment, assumptions: Assumptions): Scenario[] {
  const allChanges = impact.changes.map((c) => c.findingId);
  const chosen = new Set((assumptions.includedFindingIds ?? allChanges).filter((fid) => allChanges.includes(fid)));
  const excluded = allChanges.filter((fid) => !chosen.has(fid));
  const baseTrace = [`report=${impact.inputs.reportId}`, `included=${[...chosen].join(',') || 'none'}`];
  const baseCapacity = assumptions.capacityDaysPerWeek;
  const capTrace = baseCapacity ? [`capacity=${baseCapacity}d/week`] : [];

  const aOutcomes = skillOutcomes(impact, assumptions, chosen, true);
  const added = assumptions.addedCapacityDaysPerWeek ?? 0;
  const planA: Scenario = {
    id: 'A',
    name: 'Accept and add resources',
    summary: 'Take the change now and add people or specialists for the missing skills.',
    scope: { included: [...chosen], deferredChanges: excluded, deferredBaseline: [] },
    skills: countSkills(aOutcomes, [...baseTrace, `specialists=${(assumptions.specialistSkills ?? []).join(',') || 'none'}`]),
    timeline: timeline(
      effortFor([...chosen], assumptions),
      baseCapacity ? baseCapacity + added : undefined,
      [...capTrace, `added_capacity=${added}d/week`],
      assumptions.targetWeeks,
    ),
    milestones: [],
    risks: risksFor(impact, chosen, aOutcomes),
    affectedIssues: affected(impact, chosen),
    dependencies: dependencyRefs(impact, chosen),
    trace: [...baseTrace, 'Plan A covers skills named in specialistSkills and adds addedCapacityDaysPerWeek.'],
  };

  const bOutcomes = skillOutcomes(impact, assumptions, chosen, false);
  const deferredBaseline = assumptions.deferredRequirementIds ?? [];
  const saved = assumptions.deferredEffortDays ?? 0;
  const planB: Scenario = {
    id: 'B',
    name: 'Accept and move baseline work to Phase 2',
    summary: 'Take the change and push selected approved requirements to a later phase to keep the timeline.',
    scope: { included: [...chosen], deferredChanges: excluded, deferredBaseline },
    skills: countSkills(bOutcomes, baseTrace),
    timeline: timeline(
      effortFor([...chosen], assumptions, -saved, deferredBaseline.length ? [`deferred=${deferredBaseline.join(',')}`, `saved=${saved}d`] : []),
      baseCapacity,
      capTrace,
      assumptions.targetWeeks,
    ),
    milestones: [],
    risks: [
      ...risksFor(impact, chosen, bOutcomes),
      ...(deferredBaseline.length
        ? [{
            id: 'B-deferred',
            rule: 'Deferring approved scope changes what was agreed with the client',
            severity: 'medium' as const,
            title: `Defers ${deferredBaseline.length} approved requirement(s)`,
            detail: 'Needs client agreement and a baseline update.',
            findingIds: [],
            evidence: deferredBaseline,
          }]
        : []),
    ],
    affectedIssues: affected(impact, chosen),
    dependencies: dependencyRefs(impact, chosen),
    trace: [...baseTrace, 'Plan B subtracts deferredEffortDays for the requirements in deferredRequirementIds.'],
  };

  const cOutcomes = skillOutcomes(impact, assumptions, chosen, false);
  const uncoveredSkills = new Set(cOutcomes.filter((o) => o.outcome !== 'covered').map((o) => o.skill));
  const ready: string[] = [];
  const later: string[] = [];
  for (const change of impact.changes.filter((c) => chosen.has(c.findingId))) {
    (change.requiredSkills.some((s) => uncoveredSkills.has(s)) ? later : ready).push(change.findingId);
  }
  const m1Effort = effortFor(ready, assumptions);
  const m2Effort = effortFor(later, assumptions);
  const planC: Scenario = {
    id: 'C',
    name: 'Accept in milestones',
    summary: 'Deliver the parts the team can staff today first; schedule the rest once skills are in place.',
    scope: { included: [...chosen], deferredChanges: excluded, deferredBaseline: [] },
    skills: countSkills(cOutcomes, baseTrace),
    timeline: timeline(effortFor([...chosen], assumptions), baseCapacity, capTrace, assumptions.targetWeeks),
    milestones: [
      { name: 'Milestone 1: ready now', findingIds: ready, weeks: timeline(m1Effort, baseCapacity, capTrace).weeks, blockedBySkills: [] },
      {
        name: 'Milestone 2: after skills are covered',
        findingIds: later,
        weeks: timeline(m2Effort, baseCapacity, capTrace).weeks,
        blockedBySkills: [...uncoveredSkills].filter((s) => impact.changes.some((c) => later.includes(c.findingId) && c.requiredSkills.includes(s))),
      },
    ],
    risks: risksFor(impact, new Set(ready), cOutcomes).concat(
      later.length ? risksFor(impact, new Set(later), cOutcomes).map((r) => ({ ...r, severity: r.severity === 'high' ? ('medium' as const) : r.severity, detail: `${r.detail} (scheduled in Milestone 2)` })) : [],
    ).filter((risk, i, all) => all.findIndex((r) => r.id === risk.id) === i),
    affectedIssues: affected(impact, chosen),
    dependencies: dependencyRefs(impact, chosen),
    trace: [...baseTrace, 'Plan C puts a change in Milestone 1 only if every skill it needs is covered.'],
  };

  const none = new Set<string>();
  const unresolved = impact.risks.filter((r) => r.rule.startsWith('R1') || r.rule.startsWith('R4'));
  const planD: Scenario = {
    id: 'D',
    name: 'Defer the change',
    summary: 'Keep the approved baseline. Record the request as a formal change request for later.',
    scope: { included: [], deferredChanges: allChanges, deferredBaseline: [] },
    skills: countSkills([], baseTrace),
    timeline: timeline(calculated(0, 'no changes included', []), baseCapacity, capTrace, assumptions.targetWeeks),
    milestones: [],
    risks: unresolved.map((r) => ({ ...r, id: `D-${r.id}`, severity: 'medium' as const, title: `Unresolved: ${r.title}`, detail: 'The client request stays open; expectations may diverge from the baseline.' })),
    affectedIssues: [],
    dependencies: dependencyRefs(impact, none),
    trace: [...baseTrace, 'Plan D includes no changes; contradictions and unclear requests remain open.'],
  };

  return [planA, planB, planC, planD];
}

const severityScore = (risks: Risk[]) => risks.reduce((s, r) => s + (r.severity === 'high' ? 3 : r.severity === 'medium' ? 1 : 0), 0);

export function recommend(scenarios: Scenario[], impact: ImpactAssessment): Recommendation {
  const reasons: string[] = [];
  const changes = impact.changes.length;
  if (changes === 0) {
    return { scenarioId: 'D', basis: 'rule-based', reasons: ['No additions or modifications were found against the baseline.'] };
  }
  const viable = scenarios.filter((s) => s.id !== 'D' && s.timeline.withinTarget.value !== false);
  const pool = viable.length ? viable : scenarios.filter((s) => s.id !== 'D');
  const ranked = [...pool].sort(
    (a, b) =>
      (a.skills.uncovered.value ?? 0) - (b.skills.uncovered.value ?? 0) ||
      severityScore(a.risks) - severityScore(b.risks) ||
      'CABD'.indexOf(a.id) - 'CABD'.indexOf(b.id),
  );
  const best = ranked[0];
  reasons.push(`${best.skills.uncovered.value ?? 0} required skill(s) stay uncovered under Plan ${best.id}.`);
  reasons.push(`Risk score ${severityScore(best.risks)} (high = 3, medium = 1).`);
  if (best.timeline.withinTarget.value === true) reasons.push('Fits the target timeline under the entered assumptions.');
  if (best.timeline.weeks.value === null) reasons.push('Timeline unknown: enter effort and capacity to compare durations.');
  if (impact.risks.some((r) => r.rule.startsWith('R1'))) reasons.push('A contradiction with approved scope needs explicit client agreement whichever plan is chosen.');
  return { scenarioId: best.id, basis: 'rule-based', reasons };
}
