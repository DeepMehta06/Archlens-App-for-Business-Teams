import { describe, expect, it } from 'vitest';
import { assessImpact, overlap, type Assumptions } from '../src/domain/impact';
import { recommend, simulate } from '../src/domain/scenarios';
import { sampleJiraState } from '../src/adapters/local/mockJira';
import { capability, report } from './fixtures';

const issues = sampleJiraState().issues;
const base = (assumptions: Assumptions = {}, cap = capability as typeof capability | null) =>
  assessImpact({
    report,
    capability: cap,
    capabilityState: cap ? 'available' : 'unavailable',
    issues,
    jiraFetchedAt: '2026-12-21T10:00:00Z',
    requirementLinks: { itm_timeline: ['PAY-6'] },
    assumptions,
    now: '2026-12-21T10:00:00Z',
  });

describe('impact engine', () => {
  it('counts scope changes from the ArchLens report and ignores unchanged claims', () => {
    const impact = base();
    expect(impact.scope.added.value).toBe(1);
    expect(impact.scope.modified.value).toBe(1);
    expect(impact.scope.unchanged.value).toBe(1);
    expect(impact.changes.map((c) => c.findingId)).toEqual(['F1', 'F2']);
    expect(impact.scope.added.kind).toBe('calculated');
  });

  it('marks linked issues as measured and text matches as calculated', () => {
    const f2 = base().changes.find((c) => c.findingId === 'F2')!;
    const linked = f2.affectedIssues.find((i) => i.key === 'PAY-6')!;
    expect(linked.reason.kind).toBe('measured');
    const noLinks = assessImpact({ ...baseInput(), requirementLinks: {} }).changes.find((c) => c.findingId === 'F2')!;
    expect(noLinks.affectedIssues.find((i) => i.key === 'PAY-6')!.reason.kind).toBe('calculated');
  });

  it('raises a contradiction risk with both quotes as evidence', () => {
    const risk = base().risks.find((r) => r.id === 'F2-R1')!;
    expect(risk.severity).toBe('high');
    expect(risk.evidence.join(' ')).toContain('12 weeks');
    expect(risk.evidence.join(' ')).toContain('Timeline 8 weeks');
  });

  it('reports skill gaps and unknown capability, never zero for unassessed', () => {
    const impact = base();
    expect(impact.risks.some((r) => r.id === 'S-api development-R2' && r.severity === 'high')).toBe(true);
    expect(impact.risks.some((r) => r.id === 'S-financial regulations-R3')).toBe(true);
    expect(impact.skills.unassessed.value).toBe(1);
    expect(impact.changes[0].requiredSkills).toEqual(['Payment Systems', 'API Development', 'Financial Regulations']);
  });

  it('keeps capability unknown when AdiVirtus is unavailable', () => {
    const impact = base({}, null);
    expect(impact.skills.coverageRatio.kind).toBe('unknown');
    expect(impact.skills.items).toEqual([]);
    expect(impact.scope.added.value).toBe(1);
  });

  it('refuses to invent timelines without effort and capacity assumptions', () => {
    const impact = base();
    expect(impact.delivery.weeks.kind).toBe('unknown');
    expect(impact.delivery.effortDays.note).toContain('F1');
    const withAssumptions = base({ effortDays: { F1: 15, F2: 0 }, capacityDaysPerWeek: 5 });
    expect(withAssumptions.delivery.weeks.value).toBe(3);
    expect(withAssumptions.delivery.weeks.kind).toBe('calculated');
    expect(withAssumptions.delivery.weeks.trace).toEqual(['F1=15d', 'F2=0d', 'capacity=5d/week']);
  });

  it('flags in-progress work and blocking links on affected issues', () => {
    const impact = assessImpact({ ...baseInput(), requirementLinks: { itm_timeline: ['PAY-2'] } });
    expect(impact.jira.inProgressAffected.value).toBe(1);
    expect(impact.jira.blockingLinks.value).toBe(1);
    expect(impact.dependencies.some((d) => d.detail.includes('PAY-2 blocks PAY-3'))).toBe(true);
  });

  it('computes term overlap symmetrically on the shorter text', () => {
    expect(overlap('Release plan for 8 week delivery', 'delivery release plan within 8 weeks')).toBe(1);
    expect(overlap('', 'anything')).toBe(0);
  });
});

function baseInput() {
  return {
    report,
    capability,
    capabilityState: 'available' as const,
    issues,
    jiraFetchedAt: '2026-12-21T10:00:00Z',
    requirementLinks: {} as Record<string, string[]>,
    assumptions: {},
    now: '2026-12-21T10:00:00Z',
  };
}

describe('what-if simulator', () => {
  const assumptions: Assumptions = { effortDays: { F1: 20, F2: 2 }, capacityDaysPerWeek: 5, addedCapacityDaysPerWeek: 5, specialistSkills: ['API Development', 'Financial Regulations'], deferredRequirementIds: ['itm_upi'], deferredEffortDays: 10, targetWeeks: 4 };

  it('plan A covers named skills with specialists and uses added capacity', () => {
    const [a] = simulate(base(assumptions), assumptions);
    expect(a.skills.uncovered.value).toBe(0);
    expect(a.skills.unknown.value).toBe(0);
    expect(a.skills.covered.kind).toBe('assumption');
    expect(a.timeline.weeks.value).toBe(2.2);
    expect(a.timeline.weeks.trace).toContain('added_capacity=5d/week');
    expect(a.risks.some((r) => r.id.startsWith('S-api'))).toBe(false);
  });

  it('plan B subtracts deferred effort and adds a client-agreement risk', () => {
    const b = simulate(base(assumptions), assumptions)[1];
    expect(b.timeline.effortDays.value).toBe(12);
    expect(b.timeline.weeks.value).toBe(2.4);
    expect(b.risks.some((r) => r.id === 'B-deferred')).toBe(true);
    expect(b.scope.deferredBaseline).toEqual(['itm_upi']);
  });

  it('plan C puts changes needing uncovered skills in milestone 2', () => {
    const c = simulate(base(assumptions), assumptions)[2];
    expect(c.milestones[0].findingIds).toEqual(['F2']);
    expect(c.milestones[1].findingIds).toEqual(['F1']);
    expect(c.milestones[1].blockedBySkills).toEqual(expect.arrayContaining(['API Development', 'Financial Regulations']));
    expect(c.milestones[0].weeks.value).toBe(0.4);
  });

  it('plan D changes nothing but keeps contradictions open', () => {
    const d = simulate(base(assumptions), assumptions)[3];
    expect(d.scope.included).toEqual([]);
    expect(d.timeline.effortDays.value).toBe(0);
    expect(d.risks.some((r) => r.title.startsWith('Unresolved'))).toBe(true);
  });

  it('skill overrides simulate team changes and are labelled as assumptions', () => {
    const tuned: Assumptions = { skillOverrides: { 'api development': 75 } };
    const a = simulate(base(tuned), tuned)[0];
    const api = a.skills.outcomes.find((o) => o.skillKey === 'api development')!;
    expect(api.outcome).toBe('covered');
    expect(api.reason).toContain('assumed team competency 75');
  });

  it('excluding a change removes its skills and risks from every plan', () => {
    const only: Assumptions = { includedFindingIds: ['F2'] };
    const [a] = simulate(base(only), only);
    expect(a.skills.outcomes).toEqual([]);
    expect(a.scope.deferredChanges).toEqual(['F1']);
  });

  it('recommendation is rule-based and explains itself', () => {
    const impact = base(assumptions);
    const rec = recommend(simulate(impact, assumptions), impact);
    expect(rec.basis).toBe('rule-based');
    expect(rec.scenarioId).toBe('A');
    expect(rec.reasons.join(' ')).toContain('contradiction');
  });
});
