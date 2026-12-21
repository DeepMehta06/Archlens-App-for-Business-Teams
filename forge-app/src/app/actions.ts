/**
 * Rovo actions. The agent can read the baseline, start an analysis and read its results; it
 * cannot approve scope, record decisions or write to Jira. Those stay behind human clicks.
 * Responses are compact summaries well under the 1 MB action limit.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { changedFindings } from '../domain/impact';
import type { Workflow, Ctx } from './workflow';

const projectKey = z.string().regex(/^[A-Z][A-Z0-9_]{1,49}$/);

export const actionSchemas = {
  getScopeBaseline: z.object({ projectKey }),
  analyzeScopeChange: z.object({ projectKey, incomingText: z.string().min(1).max(20_000), requestId: z.string().regex(/^[A-Za-z0-9._:-]{8,100}$/).optional() }),
  getChangeAnalysis: z.object({ projectKey, analysisId: z.string().min(1).max(120) }),
  getTeamCapability: z.object({ projectKey, analysisId: z.string().min(1).max(120) }),
  getTeamAnalytics: z.object({ projectKey }),
  getLearningPlans: z.object({ projectKey }),
};

export async function getScopeBaseline(wf: Workflow, ctx: Ctx) {
  const { items } = await wf.ledger(ctx);
  const baselines = await wf.baselines(ctx);
  const latest = baselines.sort((a, b) => b.version - a.version)[0];
  return {
    baseline: latest ? { version: latest.version, label: latest.label, createdAt: latest.created_at } : null,
    approvedRequirements: items
      .filter((i) => i.approval_status === 'approved')
      .map((i) => ({ id: i.display_id, type: i.item_type, title: i.title, description: i.description, certainty: i.evidence_status, verifiedEvidence: `${i.evidence_verified}/${i.evidence_total}` })),
    awaitingReview: items.filter((i) => i.approval_status === 'needs_review').length,
    note: 'Only humans can approve requirements or freeze a baseline in the ArchLens project page.',
  };
}

export async function analyzeScopeChange(wf: Workflow, ctx: Ctx, input: { incomingText: string; requestId?: string }) {
  const requestId = input.requestId ?? `rovo-${createHash('sha256').update(input.incomingText).digest('hex').slice(0, 32)}`;
  const view = await wf.startAnalysis(ctx, { incomingText: input.incomingText, label: 'From Rovo', requestId: requestId.slice(0, 100) });
  return {
    analysisId: view.analysis.id,
    status: view.analysis.status,
    stages: Object.fromEntries(Object.entries(view.analysis.stages).map(([k, v]) => [k, v.status])),
    next: view.analysis.status === 'running' ? 'Call get-change-analysis with this analysisId in a few seconds.' : 'Results are ready.',
  };
}

export async function getChangeAnalysis(wf: Workflow, ctx: Ctx, analysisId: string) {
  const view = await wf.advance(ctx, analysisId);
  const findings = view.report ? changedFindings(view.report) : [];
  return {
    analysisId,
    status: view.analysis.status,
    baselineVersion: view.analysis.snapshotVersion,
    changes: findings.map((f) => ({
      id: `F${f.index + 1}`,
      type: f.scope_change_type,
      claim: f.incoming_claim,
      clientQuote: f.incoming_evidence.quote,
      quoteVerified: f.incoming_evidence.verified,
      originalRequirements: f.original_requirements.map((r) => ({ id: r.display_id, text: r.description, quotes: r.evidence.map((e) => e.quote).filter(Boolean) })),
      explanation: f.explanation,
      confidence: f.confidence,
    })),
    unchangedClaims: view.report ? view.report.findings.length - findings.length : 0,
    risks: view.outputs?.impact.risks.map((r) => ({ severity: r.severity, title: r.title, rule: r.rule })) ?? [],
    scenarios: view.outputs?.scenarios.map((s) => ({ id: s.id, name: s.name, uncoveredSkills: s.skills.uncovered.value, weeks: s.timeline.weeks.value, weeksKind: s.timeline.weeks.kind, risks: s.risks.length })) ?? [],
    suggestion: view.outputs?.recommendation ?? null,
    decisionNote: 'The project manager records the decision and creates any Jira change request in the ArchLens project page.',
  };
}

export async function getTeamCapability(wf: Workflow, ctx: Ctx, analysisId: string) {
  const view = await wf.getAnalysis(ctx, analysisId);
  if (!view.capability) return { analysisId, status: view.analysis.stages.capability.status, skills: [], note: 'Capability analysis is not available for this analysis yet.' };
  return {
    analysisId,
    summary: view.capability.coverage.summary,
    skills: view.capability.coverage.skills.map((s) => ({
      skill: s.name,
      category: s.category,
      requiredLevel: s.required_level,
      status: s.status,
      priority: s.priority ?? null,
      bestCompetency: s.best_competency,
      bestMember: s.best_member?.display_name ?? null,
      requiredBy: s.required_by,
      rootProblems: (s.root_problems ?? []).map((r) => `${r.member}: ${r.text}`),
      businessImpact: s.business_impact ?? null,
    })),
    note: 'unassessed means nobody on the team has an AdiVirtus assessment or manager rating for that skill; it is unknown, not zero.',
  };
}

export async function getTeamAnalytics(wf: Workflow, ctx: Ctx) {
  const a = await wf.teamAnalytics(ctx);
  return {
    gapThreshold: a.gap_threshold,
    evidencePoints: a.evidence_points,
    membersWithoutEvidence: a.without_evidence,
    distribution: a.distribution,
    criticalGaps: a.critical_gaps.map((c) => ({ kind: c.kind, skill: c.skill, best: c.best, detail: c.detail })),
    categories: a.categories,
    note: 'Built only from recorded assessments and manager ratings. Skills nobody has evidence for are not listed, and members without evidence are named above; absence of data is not a zero.',
  };
}

export async function getLearningPlans(wf: Workflow, ctx: Ctx) {
  const { paths } = await wf.learningPaths(ctx);
  return {
    plans: paths.map((p) => ({
      skill: p.skill_name,
      accountId: p.account_id,
      status: p.status,
      from: p.current_competency,
      to: p.target_competency,
      steps: p.path?.nodes.length ?? 0,
      completedSteps: p.completed_nodes.length,
      projectedCompetency: p.projected_competency,
      generatedBy: p.source ?? null,
    })),
    note: 'projectedCompetency is a projection from completed steps, not a measured score. Only a new assessment measures real progress.',
  };
}
