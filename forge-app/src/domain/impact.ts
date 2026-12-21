/**
 * Delivery impact engine. Combines the ArchLens change report (what changed, with evidence),
 * AdiVirtus capability coverage (which skills are needed and who has them) and the live Jira
 * project (which work is affected) into one assessment. Pure function: same inputs, same output.
 *
 * Rules are deliberately simple and written down in RULES so a reviewer can check every
 * conclusion. No effort, cost or capacity number is ever produced without a user assumption.
 */
import { assumed, calculated, measured, unknown, type Valued } from './provenance';
import type { CapabilityResult, ChangeReport, CoverageSkill, JiraIssue, ScopeChangeType, ScopeFinding } from './types';

export const RULES = {
  issueMatchThreshold: 0.34,
  ruleIds: {
    contradiction: 'R1: an incoming request contradicts an approved, evidence-backed requirement',
    missingSkill: 'R2: a required skill has no team member at or above the AdiVirtus gap threshold',
    unassessedSkill: 'R3: a required skill has no assessment or rating for anyone on the team',
    ambiguous: 'R4: a change could not be classified against the baseline',
    activeWork: 'R5: the change touches Jira work that is already in progress or done',
    blockedDependency: 'R6: an affected issue has blocking links to other work',
    lowConfidence: 'R7: the scope classification has low confidence',
  },
} as const;

export interface Assumptions {
  includedFindingIds?: string[];
  effortDays?: Record<string, number>;
  capacityDaysPerWeek?: number;
  addedCapacityDaysPerWeek?: number;
  specialistSkills?: string[];
  deferredRequirementIds?: string[];
  deferredEffortDays?: number;
  skillOverrides?: Record<string, number>;
  targetWeeks?: number;
}

export interface ChangeImpact {
  findingId: string;
  type: ScopeChangeType;
  claim: string;
  confidence: string;
  originalRequirementIds: string[];
  originalDisplayIds: string[];
  evidenceVerified: boolean;
  requiredSkills: string[];
  affectedIssues: Array<{ key: string; summary: string; status: string; statusCategory: string; reason: Valued<string> }>;
}

export interface Risk {
  id: string;
  rule: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  findingIds: string[];
  evidence: string[];
}

export interface ImpactAssessment {
  generatedAt: string;
  inputs: {
    reportId: string;
    snapshotVersion: number | null;
    capability: 'available' | 'unavailable' | 'not_needed';
    jira: 'available' | 'unavailable';
    jiraFetchedAt: string | null;
  };
  scope: {
    added: Valued<number>;
    modified: Valued<number>;
    ambiguous: Valued<number>;
    unchanged: Valued<number>;
  };
  changes: ChangeImpact[];
  skills: {
    required: Valued<number>;
    covered: Valued<number>;
    gaps: Valued<number>;
    unassessed: Valued<number>;
    coverageRatio: Valued<number>;
    items: CoverageSkill[];
  };
  jira: {
    openIssues: Valued<number>;
    affectedIssues: Valued<number>;
    inProgressAffected: Valued<number>;
    blockingLinks: Valued<number>;
  };
  dependencies: Array<{ kind: 'jira_link' | 'specialist'; detail: string; refs: string[] }>;
  risks: Risk[];
  delivery: {
    effortDays: Valued<number>;
    capacityDaysPerWeek: Valued<number>;
    weeks: Valued<number>;
  };
}

const STOP = new Set(
  'the and for with that this from have will should would could into also need needs want wants must add all any are can not our your their they them was were been has had its new more only just please about'.split(' '),
);

export function tokens(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t))
      .filter((t) => !STOP.has(t)),
  );
}

export function overlap(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / Math.min(ta.size, tb.size);
}

export const findingId = (finding: ScopeFinding): string => `F${finding.index + 1}`;

export function changedFindings(report: ChangeReport): ScopeFinding[] {
  return report.findings.filter((f) => f.scope_change_type !== 'unchanged');
}

function affectedIssues(
  finding: ScopeFinding,
  issues: JiraIssue[],
  requirementLinks: Record<string, string[]>,
): ChangeImpact['affectedIssues'] {
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const result = new Map<string, ChangeImpact['affectedIssues'][number]>();
  for (const req of finding.original_requirements) {
    for (const key of requirementLinks[req.id] ?? []) {
      const issue = byKey.get(key);
      if (issue) {
        result.set(key, {
          key,
          summary: issue.summary,
          status: issue.status,
          statusCategory: issue.statusCategory,
          reason: measured(`linked to ${req.display_id}`, 'ArchLens requirement link', [req.id, key]),
        });
      }
    }
  }
  const text = [finding.incoming_claim, ...finding.original_requirements.map((r) => `${r.title} ${r.description}`)].join(' ');
  for (const issue of issues) {
    if (result.has(issue.key)) continue;
    const score = overlap(text, issue.summary);
    if (score >= RULES.issueMatchThreshold) {
      result.set(issue.key, {
        key: issue.key,
        summary: issue.summary,
        status: issue.status,
        statusCategory: issue.statusCategory,
        reason: calculated(
          `term overlap ${score.toFixed(2)}`,
          'lexical match between the change and the issue summary',
          [findingId(finding), issue.key],
          'A text match, not a confirmed link. Link the requirement to the issue to make it certain.',
        ),
      });
    }
  }
  return [...result.values()];
}

export function assessImpact(input: {
  report: ChangeReport;
  capability: CapabilityResult | null;
  capabilityState: 'available' | 'unavailable' | 'not_needed';
  issues: JiraIssue[] | null;
  jiraFetchedAt: string | null;
  requirementLinks: Record<string, string[]>;
  assumptions: Assumptions;
  now: string;
}): ImpactAssessment {
  const { report, capability, issues, requirementLinks, assumptions } = input;
  const reportRef = `ArchLens change report ${report.id}`;
  const count = (type: ScopeChangeType) =>
    calculated(report.findings.filter((f) => f.scope_change_type === type).length, reportRef, [report.id]);

  const coverageSkills = capability?.coverage.skills ?? [];
  const changes: ChangeImpact[] = changedFindings(report).map((finding) => {
    const fid = findingId(finding);
    return {
      findingId: fid,
      type: finding.scope_change_type,
      claim: finding.incoming_claim,
      confidence: finding.confidence,
      originalRequirementIds: finding.original_requirements.map((r) => r.id),
      originalDisplayIds: finding.original_requirements.map((r) => r.display_id),
      evidenceVerified: finding.incoming_evidence.verified,
      requiredSkills: coverageSkills.filter((s) => s.required_by.includes(fid)).map((s) => s.name),
      affectedIssues: issues ? affectedIssues(finding, issues, requirementLinks) : [],
    };
  });

  const capRef = 'AdiVirtus capability analysis';
  const summary = capability?.coverage.summary;
  const skillsBlock: ImpactAssessment['skills'] = capability
    ? {
        required: calculated(summary!.required_skills, capRef, ['adivirtus.required']),
        covered: calculated(summary!.covered, capRef, ['adivirtus.coverage']),
        gaps: calculated(summary!.gap + summary!.missing + summary!.below_target, capRef, ['adivirtus.coverage']),
        unassessed: calculated(summary!.unassessed, capRef, ['adivirtus.coverage'], 'No assessment or manager rating exists for these skills.'),
        coverageRatio:
          summary!.coverage_ratio === null
            ? unknown(capRef, 'No required skill has been assessed for anyone on the team.')
            : calculated(summary!.coverage_ratio, capRef, ['covered / assessed required skills']),
        items: coverageSkills,
      }
    : {
        required: unknown(capRef, input.capabilityState === 'not_needed' ? 'No changed requirements to assess.' : 'Capability analysis is not available.'),
        covered: unknown(capRef, 'Capability analysis is not available.'),
        gaps: unknown(capRef, 'Capability analysis is not available.'),
        unassessed: unknown(capRef, 'Capability analysis is not available.'),
        coverageRatio: unknown(capRef, 'Capability analysis is not available.'),
        items: [],
      };

  const jiraRef = `Jira search at ${input.jiraFetchedAt ?? 'n/a'}`;
  const affectedKeys = new Set(changes.flatMap((c) => c.affectedIssues.map((i) => i.key)));
  const affected = issues ? issues.filter((i) => affectedKeys.has(i.key)) : [];
  const blocking = affected.flatMap((i) =>
    i.links.filter((l) => /block/i.test(l.type)).map((l) => ({ from: i.key, link: l })),
  );
  const jiraBlock: ImpactAssessment['jira'] = issues
    ? {
        openIssues: measured(issues.filter((i) => i.statusCategory !== 'done').length, jiraRef),
        affectedIssues: calculated(affectedKeys.size, 'linked or matched issues', [...affectedKeys]),
        inProgressAffected: calculated(
          affected.filter((i) => i.statusCategory === 'indeterminate').length,
          jiraRef,
          affected.filter((i) => i.statusCategory === 'indeterminate').map((i) => i.key),
        ),
        blockingLinks: measured(blocking.length, jiraRef, blocking.map((b) => `${b.from}->${b.link.key}`)),
      }
    : {
        openIssues: unknown('Jira', 'Jira work items could not be loaded.'),
        affectedIssues: unknown('Jira', 'Jira work items could not be loaded.'),
        inProgressAffected: unknown('Jira', 'Jira work items could not be loaded.'),
        blockingLinks: unknown('Jira', 'Jira work items could not be loaded.'),
      };

  const dependencies: ImpactAssessment['dependencies'] = [
    ...blocking.map((b) => ({
      kind: 'jira_link' as const,
      detail: `${b.from} ${b.link.description} ${b.link.key}`,
      refs: [b.from, b.link.key],
    })),
    ...coverageSkills
      .filter((s) => s.specialist_recommended)
      .map((s) => ({ kind: 'specialist' as const, detail: `Specialist needed for ${s.name}`, refs: s.required_by })),
  ];

  const risks: Risk[] = [];
  for (const finding of changedFindings(report)) {
    const fid = findingId(finding);
    if (finding.scope_change_type === 'modification') {
      risks.push({
        id: `${fid}-R1`,
        rule: RULES.ruleIds.contradiction,
        severity: 'high',
        title: `Contradicts ${finding.original_requirements.map((r) => r.display_id).join(', ') || 'the baseline'}`,
        detail: finding.explanation,
        findingIds: [fid],
        evidence: [finding.incoming_evidence.quote ?? finding.incoming_claim, ...finding.original_requirements.flatMap((r) => r.evidence.map((e) => e.quote ?? ''))].filter(Boolean),
      });
    }
    if (finding.scope_change_type === 'ambiguous') {
      risks.push({
        id: `${fid}-R4`,
        rule: RULES.ruleIds.ambiguous,
        severity: 'medium',
        title: 'Unclear against the baseline',
        detail: 'Ask the client to clarify before committing.',
        findingIds: [fid],
        evidence: [finding.incoming_claim],
      });
    }
    if (finding.confidence === 'low') {
      risks.push({
        id: `${fid}-R7`,
        rule: RULES.ruleIds.lowConfidence,
        severity: 'low',
        title: 'Low-confidence classification',
        detail: 'Review the evidence before relying on this classification.',
        findingIds: [fid],
        evidence: [],
      });
    }
  }
  for (const skill of coverageSkills) {
    if (skill.status === 'gap' || skill.status === 'missing') {
      risks.push({
        id: `S-${skill.skill_key}-R2`,
        rule: RULES.ruleIds.missingSkill,
        severity: 'high',
        title: `${skill.name}: ${skill.status === 'missing' ? 'not available' : 'gap'} on the team`,
        detail: `Required ${skill.required_level}/100; best on team ${skill.best_competency ?? 'none'}${skill.best_member ? ` (${skill.best_member.display_name})` : ''}.`,
        findingIds: skill.required_by,
        evidence: skill.evidence_sources,
      });
    } else if (skill.status === 'below_target') {
      risks.push({
        id: `S-${skill.skill_key}-R2`,
        rule: RULES.ruleIds.missingSkill,
        severity: 'medium',
        title: `${skill.name}: below the required level`,
        detail: `Required ${skill.required_level}/100; best on team ${skill.best_competency}.`,
        findingIds: skill.required_by,
        evidence: skill.evidence_sources,
      });
    } else if (skill.status === 'unassessed') {
      risks.push({
        id: `S-${skill.skill_key}-R3`,
        rule: RULES.ruleIds.unassessedSkill,
        severity: 'medium',
        title: `${skill.name}: team capability unknown`,
        detail: 'Rate the team or run an AdiVirtus assessment for this skill.',
        findingIds: skill.required_by,
        evidence: [],
      });
    }
  }
  for (const change of changes) {
    const active = change.affectedIssues.filter((i) => i.statusCategory !== 'new');
    if (active.length) {
      risks.push({
        id: `${change.findingId}-R5`,
        rule: RULES.ruleIds.activeWork,
        severity: 'medium',
        title: `Touches ${active.length} issue(s) already started or done`,
        detail: active.map((i) => `${i.key} (${i.status})`).join(', '),
        findingIds: [change.findingId],
        evidence: active.map((i) => i.key),
      });
    }
  }
  if (blocking.length) {
    risks.push({
      id: 'J-R6',
      rule: RULES.ruleIds.blockedDependency,
      severity: 'medium',
      title: `${blocking.length} blocking link(s) on affected work`,
      detail: blocking.map((b) => `${b.from} ${b.link.description} ${b.link.key}`).join('; '),
      findingIds: [],
      evidence: blocking.map((b) => b.from),
    });
  }

  const included = assumptions.includedFindingIds ?? changes.map((c) => c.findingId);
  const effortEntries = included.map((fid) => [fid, assumptions.effortDays?.[fid]] as const);
  const missingEffort = effortEntries.filter(([, v]) => v === undefined).map(([fid]) => fid);
  const effortDays: Valued<number> =
    included.length === 0
      ? calculated(0, 'no changes included', [])
      : missingEffort.length
        ? unknown('user assumptions', `Enter estimated effort for ${missingEffort.join(', ')}.`)
        : assumed(
            effortEntries.reduce((sum, [, v]) => sum + (v ?? 0), 0),
            'user-entered effort per change',
            effortEntries.map(([fid, v]) => `${fid}=${v}d`),
          );
  const capacity: Valued<number> =
    assumptions.capacityDaysPerWeek && assumptions.capacityDaysPerWeek > 0
      ? assumed(assumptions.capacityDaysPerWeek, 'user-entered team capacity', [`capacity=${assumptions.capacityDaysPerWeek}d/week`])
      : unknown('user assumptions', 'Enter the team capacity available for this change (person-days per week).');
  const weeks: Valued<number> =
    effortDays.value !== null && capacity.value !== null
      ? calculated(
          Math.round((effortDays.value / capacity.value) * 10) / 10,
          'effort / capacity',
          [...effortDays.trace, ...capacity.trace],
          'Derived from user assumptions, not from historical velocity.',
        )
      : unknown('effort / capacity', 'Needs both effort and capacity assumptions.');

  return {
    generatedAt: input.now,
    inputs: {
      reportId: report.id,
      snapshotVersion: report.snapshot_version,
      capability: input.capabilityState,
      jira: issues ? 'available' : 'unavailable',
      jiraFetchedAt: input.jiraFetchedAt,
    },
    scope: {
      added: count('addition'),
      modified: count('modification'),
      ambiguous: count('ambiguous'),
      unchanged: count('unchanged'),
    },
    changes,
    skills: skillsBlock,
    jira: jiraBlock,
    dependencies,
    risks,
    delivery: { effortDays, capacityDaysPerWeek: capacity, weeks },
  };
}
