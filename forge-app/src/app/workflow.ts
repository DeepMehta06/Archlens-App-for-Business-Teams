/**
 * The ArchLens decision workflow:
 * approved scope -> incoming change -> evidence-based scope analysis (ArchLens) ->
 * skill and capability analysis -> delivery impact -> what-if scenarios ->
 * human decision -> Jira change request.
 *
 * Analyses advance through independent, resumable stages. Every remote call carries an
 * idempotency key derived from the analysis id and attempt number, so retries never create
 * duplicates, and a failure in one backend never discards what the other produced.
 */
import { createHash, randomBytes } from 'node:crypto';
import { suggestAssignees } from '../domain/assign';
import { toPlainText } from '../domain/document';
import { receiptDocument } from '../domain/documents';
import { awaitingClient, latestConfirmation, staleEvidence } from '../domain/followup';
import { assessImpact, changedFindings, findingId, type Assumptions } from '../domain/impact';
import { recommend, simulate, type ScenarioId } from '../domain/scenarios';
import type { CapabilityResult, ChangeReport, JiraIssue } from '../domain/types';
import type { Clock, JiraPort, StoragePort } from '../ports';
import { SkillsClient, ArchLensClient, RemoteError } from '../remote/clients';
import {
  keys,
  type ActivityRecord,
  type AnalysisOutputs,
  type AnalysisRecord,
  type DecisionOutcome,
  type DecisionRecord,
  type JiraSnapshot,
  type ProjectRecord,
  type ScopeAlertFinding,
  type ScopeAlertRecord,
  type ScopeCheckRecord,
  type StageState,
} from './records';

export interface Ctx {
  accountId: string;
  projectKey: string;
}

export class WorkflowError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) {
    super(message);
  }
}

export interface Deps {
  jira: JiraPort;
  store: StoragePort;
  archlens: ArchLensClient;
  skills: SkillsClient;
  clock: Clock;
  budgetMs?: number;
  /** how long an event handler may wait for a comparison (events have no UI to resume from) */
  eventBudgetMs?: number;
  /** delay between job polls inside one call; tests set 0 */
  pollMs?: number;
}

const digest = (...parts: string[]) => createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 20);

function verdictOf(types: string[]): 'in_scope' | 'new_scope' | 'contradicts_scope' | 'unclear' {
  if (types.includes('modification')) return 'contradicts_scope';
  if (types.includes('addition')) return 'new_scope';
  if (types.includes('ambiguous')) return 'unclear';
  return 'in_scope';
}

function stage(now: string, status: StageState['status'] = 'pending'): StageState {
  return { status, attempt: 1, jobId: null, error: null, updatedAt: now };
}

function stageError(err: unknown): StageState['error'] {
  if (err instanceof RemoteError) return { code: err.code, message: err.message, retryable: err.retryable };
  if (err instanceof WorkflowError) return { code: err.code, message: err.message, retryable: false };
  return { code: 'unexpected', message: (err as Error)?.message ?? 'Unexpected error', retryable: true };
}

const terminal = (s: StageState) => s.status === 'completed' || s.status === 'failed' || s.status === 'skipped';

/** Highest version wins; a re-created v1 (after a backend reset) beats the old v1 by creation time. */
function latestBaseline<T extends { version: number; createdAt: string }>(baselines: T[]): T | undefined {
  return [...baselines].sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt))[0];
}

export class Workflow {
  constructor(private readonly deps: Deps) {
    deps.archlens.relink = (projectKey) => this.relinkProject(projectKey);
  }

  /** ArchLens lost the project (reset database): link it again under the same Jira key. */
  private async relinkProject(projectKey: string): Promise<void> {
    const stored = await this.deps.store.get<ProjectRecord>(keys.project(projectKey));
    if (!stored) return;
    const jiraProject = await this.deps.jira.getProject(projectKey);
    const link = await this.deps.archlens.linkProject(projectKey, { name: jiraProject.name, description: jiraProject.description, my_name: null });
    // the ids Jira remembered (sources, baselines, requirements) belonged to the old database
    await this.saveProject({ ...stored, archlensProjectId: link.project_id, sources: [], baselines: [], requirementLinks: {} });
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  async log(ctx: Ctx, type: string, message: string, refs: Record<string, string> = {}): Promise<void> {
    const at = this.now();
    const record: ActivityRecord = { at, actor: ctx.accountId, type, message, refs };
    await this.deps.store.set(keys.activity(ctx.projectKey, at, randomBytes(3).toString('hex')), record);
  }

  async activity(ctx: Ctx, limit = 50): Promise<ActivityRecord[]> {
    const rows = await this.deps.store.listByPrefix<ActivityRecord>(keys.activityPrefix(ctx.projectKey), 500);
    return rows.map((r) => r.value).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }

  async project(ctx: Ctx): Promise<ProjectRecord | null> {
    return (await this.deps.store.get<ProjectRecord>(keys.project(ctx.projectKey))) ?? null;
  }

  private async requireProject(ctx: Ctx): Promise<ProjectRecord> {
    const project = await this.project(ctx);
    if (!project) throw new WorkflowError('project_not_connected', 'Connect this Jira project to ArchLens first.', 409);
    return project;
  }

  private async saveProject(project: ProjectRecord): Promise<void> {
    await this.deps.store.set(keys.project(project.projectKey), project);
  }

  async connectProject(ctx: Ctx, input: { myName?: string }): Promise<ProjectRecord> {
    const jiraProject = await this.deps.jira.getProject(ctx.projectKey);
    const link = await this.deps.archlens.linkProject(ctx.projectKey, {
      name: jiraProject.name,
      description: jiraProject.description,
      my_name: input.myName ?? null,
    });
    const existing = await this.project(ctx);
    const record: ProjectRecord = existing
      ? { ...existing, name: jiraProject.name, archlensProjectId: link.project_id }
      : {
          projectKey: ctx.projectKey,
          jiraProjectId: jiraProject.id,
          name: jiraProject.name,
          archlensProjectId: link.project_id,
          connectedAt: this.now(),
          connectedBy: ctx.accountId,
          teamAccountIds: [],
          defaultIssueTypeId: null,
          requirementLinks: {},
          sources: [],
          baselines: [],
        };
    await this.saveProject(record);
    if (!existing) await this.log(ctx, 'project.connected', `Connected ${jiraProject.name} to ArchLens`, { archlensProjectId: link.project_id });
    return record;
  }

  async addScopeDocument(ctx: Ctx, input: { text: string; label: string; me?: string; requestId: string }) {
    const project = await this.requireProject(ctx);
    const result = await this.deps.archlens.addSource(ctx.projectKey, { text: input.text, label: input.label, me: input.me }, `src-${digest(ctx.projectKey, input.requestId)}`);
    if (!project.sources.some((s) => s.sourceId === result.source.id)) {
      project.sources.push({ sourceId: result.source.id, label: input.label, jobId: result.job.id, addedAt: this.now(), addedBy: ctx.accountId });
      await this.saveProject(project);
      await this.log(ctx, 'scope.document_added', `Added scope document "${input.label}" for extraction`, { sourceId: result.source.id, jobId: result.job.id });
    }
    return { sourceId: result.source.id, job: result.job, replayed: result.replayed };
  }

  async scopeJob(ctx: Ctx, jobId: string) {
    const project = await this.requireProject(ctx);
    if (!project.sources.some((s) => s.jobId === jobId)) throw new WorkflowError('job_not_found', 'Unknown extraction job.', 404);
    return this.deps.archlens.getJob(ctx.projectKey, jobId);
  }

  async ledger(ctx: Ctx) {
    await this.requireProject(ctx);
    const [items, questions] = await Promise.all([this.deps.archlens.getLedger(ctx.projectKey), this.deps.archlens.getQuestions(ctx.projectKey)]);
    return { items, questions };
  }

  async ledgerItem(ctx: Ctx, itemId: string) {
    const project = await this.requireProject(ctx);
    const item = await this.deps.archlens.getItem(ctx.projectKey, itemId);
    return { item, jiraIssues: project.requirementLinks[itemId] ?? [] };
  }

  async setApproval(ctx: Ctx, itemId: string, approval: 'approved' | 'rejected' | 'needs_review') {
    await this.requireProject(ctx);
    const item = await this.deps.archlens.setApproval(ctx.projectKey, itemId, approval);
    await this.log(ctx, 'scope.item_reviewed', `${item.display_id} marked ${approval.replace('_', ' ')}`, { itemId });
    return item;
  }

  async freezeBaseline(ctx: Ctx, input: { label?: string; requestId: string }) {
    const project = await this.requireProject(ctx);
    const snapshot = await this.deps.archlens.createSnapshot(ctx.projectKey, input.label, `snap-${digest(ctx.projectKey, input.requestId)}`);
    if (!project.baselines.some((b) => b.snapshotId === snapshot.id)) {
      project.baselines.push({ snapshotId: snapshot.id, version: snapshot.version, label: snapshot.label, createdAt: this.now(), createdBy: ctx.accountId });
      await this.saveProject(project);
      await this.log(ctx, 'scope.baseline_frozen', `Froze baseline v${snapshot.version} with ${snapshot.snapshot_json.items.length} approved item(s)`, { snapshotId: snapshot.id });
    }
    return snapshot;
  }

  async baselines(ctx: Ctx) {
    await this.requireProject(ctx);
    return this.deps.archlens.listSnapshots(ctx.projectKey);
  }

  async linkRequirement(ctx: Ctx, input: { requirementId: string; issueKey: string; unlink?: boolean }) {
    const project = await this.requireProject(ctx);
    if (!input.issueKey.startsWith(`${ctx.projectKey}-`)) throw new WorkflowError('foreign_issue', 'Link issues from this project only.');
    const issue = await this.deps.jira.getIssue(input.issueKey);
    if (!issue) throw new WorkflowError('issue_not_found', `${input.issueKey} does not exist or you cannot see it.`, 404);
    await this.deps.archlens.getItem(ctx.projectKey, input.requirementId);
    const current = new Set(project.requirementLinks[input.requirementId] ?? []);
    if (input.unlink) current.delete(issue.key);
    else current.add(issue.key);
    project.requirementLinks[input.requirementId] = [...current];
    await this.saveProject(project);
    await this.log(ctx, input.unlink ? 'jira.requirement_unlinked' : 'jira.requirement_linked', `${input.unlink ? 'Unlinked' : 'Linked'} ${issue.key} ${input.unlink ? 'from' : 'to'} requirement`, { requirementId: input.requirementId, issueKey: issue.key });
    return project.requirementLinks;
  }

  async team(ctx: Ctx) {
    const project = await this.requireProject(ctx);
    const [users, members] = await Promise.all([
      this.deps.jira.listAssignableUsers(ctx.projectKey),
      this.deps.skills.listTeamMembers().catch((err) => {
        if (err instanceof RemoteError) return null;
        throw err;
      }),
    ]);
    return {
      jiraUsers: users,
      teamAccountIds: project.teamAccountIds,
      members: members ?? [],
      capabilityServiceAvailable: members !== null,
    };
  }

  async setTeam(ctx: Ctx, accountIds: string[]) {
    const project = await this.requireProject(ctx);
    const users = new Map((await this.deps.jira.listAssignableUsers(ctx.projectKey)).map((u) => [u.accountId, u]));
    const unknownIds = accountIds.filter((id) => !users.has(id));
    if (unknownIds.length) throw new WorkflowError('unknown_users', 'Pick team members from people assignable in this Jira project.');
    for (const id of accountIds) await this.deps.skills.putTeamMember(id, { display_name: users.get(id)!.displayName });
    project.teamAccountIds = [...new Set(accountIds)];
    await this.saveProject(project);
    await this.log(ctx, 'team.updated', `Team set to ${project.teamAccountIds.length} member(s)`);
    return project.teamAccountIds;
  }

  async rateSkills(ctx: Ctx, accountId: string, skills: Array<{ skillName: string; competency: number }>) {
    const project = await this.requireProject(ctx);
    if (!project.teamAccountIds.includes(accountId)) throw new WorkflowError('not_team_member', 'Add this person to the team first.');
    const result = await this.deps.skills.putMemberSkills(accountId, skills.map((s) => ({ skill_name: s.skillName, competency: s.competency })));
    await this.log(ctx, 'team.skills_rated', `Updated ${result.updated} skill rating(s)`, { accountId });
    return result;
  }

  async taxonomy(ctx: Ctx) {
    await this.requireProject(ctx);
    return this.deps.skills.taxonomy();
  }

  async startAnalysis(ctx: Ctx, input: { incomingText: string; label?: string; snapshotId?: string; requestId: string }) {
    const project = await this.requireProject(ctx);
    const id = `an-${digest(ctx.projectKey, input.requestId)}`;
    const existing = await this.deps.store.get<AnalysisRecord>(keys.analysis(ctx.projectKey, id));
    if (existing) return this.advance(ctx, id);
    const latest = latestBaseline(project.baselines);
    const baseline = input.snapshotId ? project.baselines.find((b) => b.snapshotId === input.snapshotId) : latest;
    if (!baseline) throw new WorkflowError('no_baseline', 'Freeze an approved baseline before analysing changes.', 409);
    const now = this.now();
    const record: AnalysisRecord = {
      id,
      projectKey: ctx.projectKey,
      createdAt: now,
      createdBy: ctx.accountId,
      incomingText: input.incomingText,
      incomingLabel: input.label ?? null,
      snapshotId: baseline.snapshotId,
      snapshotVersion: baseline.version,
      status: 'running',
      stages: { scope: stage(now), capability: stage(now), jira: stage(now) },
      reportId: null,
      assumptions: {},
      decisionIds: [],
    };
    await this.deps.store.set(keys.analysis(ctx.projectKey, id), record);
    await this.log(ctx, 'analysis.started', `Started change analysis against baseline v${baseline.version}`, { analysisId: id });
    return this.advance(ctx, id);
  }

  async getAnalysisRecord(ctx: Ctx, id: string): Promise<AnalysisRecord> {
    const record = await this.deps.store.get<AnalysisRecord>(keys.analysis(ctx.projectKey, id));
    if (!record) throw new WorkflowError('analysis_not_found', 'Analysis not found.', 404);
    return record;
  }

  private async save(record: AnalysisRecord) {
    await this.deps.store.set(keys.analysis(record.projectKey, record.id), record);
  }

  async advance(ctx: Ctx, id: string) {
    const record = await this.getAnalysisRecord(ctx, id);
    const started = Date.now();
    const budget = this.deps.budgetMs ?? 15_000;
    let progressed = true;
    while (progressed && Date.now() - started < budget) {
      progressed = false;
      progressed = (await this.stepScope(ctx, record)) || progressed;
      progressed = (await this.stepJira(ctx, record)) || progressed;
      progressed = (await this.stepCapability(ctx, record)) || progressed;
      if (progressed) await this.save(record);
    }
    await this.finalize(ctx, record);
    return this.analysisView(ctx, record);
  }

  private async stepScope(ctx: Ctx, record: AnalysisRecord): Promise<boolean> {
    const s = record.stages.scope;
    try {
      if (s.status === 'pending') {
        const res = await this.deps.archlens.createCompareJob(ctx.projectKey, { snapshot_id: record.snapshotId, incoming_text: record.incomingText }, `cmp-${record.id}-${s.attempt}`);
        Object.assign(s, { status: 'running', jobId: res.job.id, updatedAt: this.now(), error: null });
        return true;
      }
      if (s.status === 'running' && s.jobId) {
        const job = await this.deps.archlens.getJob(ctx.projectKey, s.jobId);
        if (job.status === 'completed') {
          const reportId = String(job.result_json?.change_report_id ?? '');
          if (!reportId) throw new WorkflowError('report_missing', 'ArchLens finished without a change report.');
          const report = await this.deps.archlens.getChangeReport(ctx.projectKey, reportId);
          await this.deps.store.set(keys.report(ctx.projectKey, record.id), report);
          record.reportId = reportId;
          Object.assign(s, { status: 'completed', updatedAt: this.now() });
          await this.log(ctx, 'analysis.scope_completed', `ArchLens classified ${report.findings.length} incoming claim(s)`, { analysisId: record.id, reportId });
          return true;
        }
        if (job.status === 'failed') {
          Object.assign(s, { status: 'failed', updatedAt: this.now(), error: { code: 'archlens_job_failed', message: job.error_message ?? 'Scope analysis failed.', retryable: true } });
          await this.log(ctx, 'analysis.scope_failed', 'Scope analysis failed', { analysisId: record.id });
          return true;
        }
      }
    } catch (err) {
      Object.assign(s, { status: 'failed', updatedAt: this.now(), error: stageError(err) });
      return true;
    }
    return false;
  }

  private async stepJira(ctx: Ctx, record: AnalysisRecord): Promise<boolean> {
    const s = record.stages.jira;
    if (s.status !== 'pending') return false;
    try {
      const issues = await this.deps.jira.searchIssues(ctx.projectKey, 100);
      const snapshot: JiraSnapshot = { fetchedAt: this.now(), issues };
      await this.deps.store.set(keys.jira(ctx.projectKey, record.id), snapshot);
      Object.assign(s, { status: 'completed', updatedAt: this.now(), error: null });
    } catch (err) {
      Object.assign(s, { status: 'failed', updatedAt: this.now(), error: stageError(err) });
    }
    return true;
  }

  private async stepCapability(ctx: Ctx, record: AnalysisRecord): Promise<boolean> {
    const s = record.stages.capability;
    if (record.stages.scope.status !== 'completed' || terminal(s)) return false;
    try {
      if (s.status === 'pending') {
        const report = await this.deps.store.get<ChangeReport>(keys.report(ctx.projectKey, record.id));
        const changed = report ? changedFindings(report) : [];
        if (!changed.length) {
          Object.assign(s, { status: 'skipped', updatedAt: this.now() });
          return true;
        }
        const project = await this.requireProject(ctx);
        const res = await this.deps.skills.createCapabilityJob(
          {
            project: { key: ctx.projectKey, name: project.name },
            requirements: changed.map((f) => ({
              id: findingId(f),
              title: f.original_requirements.map((r) => r.title).join('; ').slice(0, 300),
              text: [f.incoming_evidence.quote ?? f.incoming_claim, ...f.original_requirements.map((r) => `Original: ${r.description}`)].join(' ').slice(0, 4000),
            })),
            team_account_ids: project.teamAccountIds,
          },
          `cap-${record.id}-${s.attempt}`,
        );
        Object.assign(s, { status: 'running', jobId: res.job.id, updatedAt: this.now(), error: null });
        return true;
      }
      if (s.status === 'running' && s.jobId) {
        const job = await this.deps.skills.getCapabilityJob(s.jobId);
        if (job.status === 'completed' && job.result) {
          await this.deps.store.set(keys.capability(ctx.projectKey, record.id), job.result);
          Object.assign(s, { status: 'completed', updatedAt: this.now() });
          await this.log(ctx, 'analysis.capability_completed', `ArchLens assessed ${job.result.coverage.summary.required_skills} required skill(s)`, { analysisId: record.id });
          return true;
        }
        if (job.status === 'failed') {
          Object.assign(s, { status: 'failed', updatedAt: this.now(), error: { code: 'skills_job_failed', message: job.error_message ?? 'Capability analysis failed.', retryable: true } });
          await this.log(ctx, 'analysis.capability_failed', 'Capability analysis failed; scope results are kept', { analysisId: record.id });
          return true;
        }
      }
    } catch (err) {
      Object.assign(s, { status: 'failed', updatedAt: this.now(), error: stageError(err) });
      return true;
    }
    return false;
  }

  private async finalize(ctx: Ctx, record: AnalysisRecord) {
    const { scope, capability, jira } = record.stages;
    let status = record.status;
    if (scope.status === 'failed') status = 'failed';
    else if (scope.status === 'completed' && terminal(capability) && terminal(jira)) {
      status = capability.status === 'failed' || jira.status === 'failed' ? 'partial' : 'ready';
    } else status = 'running';
    const changed = status !== record.status;
    record.status = status;
    if (status === 'ready' || status === 'partial') {
      const outputs = await this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, record.id));
      if (!outputs || changed) await this.recompute(ctx, record);
    }
    if (changed) {
      await this.save(record);
      if (status !== 'running') await this.log(ctx, `analysis.${status}`, `Analysis ${status}`, { analysisId: record.id });
    }
  }

  private async recompute(ctx: Ctx, record: AnalysisRecord): Promise<AnalysisOutputs | null> {
    const report = await this.deps.store.get<ChangeReport>(keys.report(ctx.projectKey, record.id));
    if (!report) return null;
    const capability = (await this.deps.store.get<CapabilityResult>(keys.capability(ctx.projectKey, record.id))) ?? null;
    const jira = (await this.deps.store.get<JiraSnapshot>(keys.jira(ctx.projectKey, record.id))) ?? null;
    const project = await this.requireProject(ctx);
    const impact = assessImpact({
      report,
      capability,
      capabilityState: record.stages.capability.status === 'skipped' ? 'not_needed' : capability ? 'available' : 'unavailable',
      issues: jira?.issues ?? null,
      jiraFetchedAt: jira?.fetchedAt ?? null,
      requirementLinks: project.requirementLinks,
      assumptions: record.assumptions,
      now: this.now(),
    });
    const scenarios = simulate(impact, record.assumptions);
    const outputs: AnalysisOutputs = { impact, scenarios, recommendation: recommend(scenarios, impact), computedAt: this.now() };
    await this.deps.store.set(keys.outputs(ctx.projectKey, record.id), outputs);
    return outputs;
  }

  async retryStage(ctx: Ctx, id: string, stageName: 'scope' | 'capability' | 'jira') {
    const record = await this.getAnalysisRecord(ctx, id);
    const s = record.stages[stageName];
    if (s.status !== 'failed') throw new WorkflowError('not_failed', 'Only failed stages can be retried.');
    record.stages[stageName] = { ...stage(this.now()), attempt: s.attempt + 1 };
    if (stageName === 'scope') record.stages.capability = { ...stage(this.now()), attempt: record.stages.capability.attempt + 1 };
    record.status = 'running';
    await this.save(record);
    await this.log(ctx, 'analysis.retry', `Retrying ${stageName} analysis (attempt ${s.attempt + 1})`, { analysisId: id });
    return this.advance(ctx, id);
  }

  async updateAssumptions(ctx: Ctx, id: string, assumptions: Assumptions) {
    const record = await this.getAnalysisRecord(ctx, id);
    record.assumptions = assumptions;
    await this.save(record);
    await this.recompute(ctx, record);
    await this.log(ctx, 'simulator.assumptions_updated', 'Updated What-If assumptions', { analysisId: id });
    return this.analysisView(ctx, record);
  }

  async analysisView(ctx: Ctx, record: AnalysisRecord) {
    const [report, capability, outputs] = await Promise.all([
      this.deps.store.get<ChangeReport>(keys.report(ctx.projectKey, record.id)),
      this.deps.store.get<CapabilityResult>(keys.capability(ctx.projectKey, record.id)),
      this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, record.id)),
    ]);
    const decisions = await Promise.all(record.decisionIds.map((d) => this.deps.store.get<DecisionRecord>(keys.decision(ctx.projectKey, d))));
    return { analysis: record, report: report ?? null, capability: capability ?? null, outputs: outputs ?? null, decisions: decisions.filter(Boolean) as DecisionRecord[] };
  }

  async getAnalysis(ctx: Ctx, id: string) {
    return this.analysisView(ctx, await this.getAnalysisRecord(ctx, id));
  }

  async listAnalyses(ctx: Ctx) {
    const rows = await this.deps.store.listByPrefix<AnalysisRecord>(keys.analysisPrefix(ctx.projectKey), 200);
    return rows.map((r) => r.value).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async recordDecision(
    ctx: Ctx,
    input: {
      analysisId: string;
      scenarioId: ScenarioId;
      outcome: DecisionOutcome;
      notes: string;
      requestId: string;
      changeRequest?: { issueTypeId: string; summary: string; linkIssueKeys: string[] };
    },
  ) {
    const record = await this.getAnalysisRecord(ctx, input.analysisId);
    if (record.status !== 'ready' && record.status !== 'partial') throw new WorkflowError('analysis_not_ready', 'Wait for the analysis to finish before deciding.', 409);
    const id = `dec-${digest(ctx.projectKey, input.analysisId, input.requestId)}`;
    const existing = await this.deps.store.get<DecisionRecord>(keys.decision(ctx.projectKey, id));
    if (existing) return existing.jira.status === 'pending' || existing.jira.status === 'failed' ? this.executeJira(ctx, existing) : existing;
    const outputs = await this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, record.id));
    const wantsIssue = input.outcome === 'approved' && !!input.changeRequest;
    for (const key of input.changeRequest?.linkIssueKeys ?? []) {
      if (!key.startsWith(`${ctx.projectKey}-`)) throw new WorkflowError('foreign_issue', 'Link issues from this project only.');
    }
    const decision: DecisionRecord = {
      id,
      projectKey: ctx.projectKey,
      analysisId: record.id,
      reportId: record.reportId,
      scenarioId: input.scenarioId,
      outcome: input.outcome,
      notes: input.notes,
      decidedBy: ctx.accountId,
      decidedAt: this.now(),
      assumptions: record.assumptions,
      recommendedScenarioId: outputs?.recommendation.scenarioId ?? null,
      jira: {
        requested: wantsIssue,
        status: wantsIssue ? 'pending' : 'not_requested',
        issueTypeId: input.changeRequest?.issueTypeId ?? null,
        summary: input.changeRequest?.summary ?? null,
        linkIssueKeys: input.changeRequest?.linkIssueKeys ?? [],
        issueKey: null,
        linked: [],
        error: null,
      },
    };
    await this.deps.store.set(keys.decision(ctx.projectKey, id), decision);
    record.decisionIds = [...new Set([...record.decisionIds, id])];
    await this.save(record);
    await this.log(ctx, 'decision.recorded', `Decision: Plan ${input.scenarioId} ${input.outcome.replace('_', ' ')}`, { analysisId: record.id, decisionId: id });
    return wantsIssue ? this.executeJira(ctx, decision) : decision;
  }

  private changeRequestDescription(decision: DecisionRecord, report: ChangeReport | undefined, outputs: AnalysisOutputs | undefined): string {
    const lines: string[] = [
      `Scope change decision recorded in ArchLens (decision ${decision.id}, analysis ${decision.analysisId}).`,
      `Chosen plan: ${decision.scenarioId}${decision.recommendedScenarioId ? ` (rule-based suggestion was ${decision.recommendedScenarioId})` : ''}.`,
      decision.notes ? `Decision notes: ${decision.notes}` : '',
      '',
      'Changes against the approved baseline:',
    ];
    for (const f of report ? changedFindings(report) : []) {
      lines.push(`- ${findingId(f)} [${f.scope_change_type}] ${f.incoming_claim}`);
      if (f.incoming_evidence.quote) lines.push(`  Client said: "${f.incoming_evidence.quote}"`);
      for (const r of f.original_requirements) lines.push(`  Approved ${r.display_id}: ${r.description}`);
    }
    const scenario = outputs?.scenarios.find((s) => s.id === decision.scenarioId);
    if (scenario) {
      lines.push('', `Plan ${scenario.id}: ${scenario.name}`);
      lines.push(`Uncovered skills: ${scenario.skills.uncovered.value ?? 'unknown'}; unassessed: ${scenario.skills.unknown.value ?? 'unknown'}.`);
      lines.push(`Timeline: ${scenario.timeline.weeks.value === null ? `unknown (${scenario.timeline.weeks.note})` : `${scenario.timeline.weeks.value} weeks, ${scenario.timeline.weeks.kind}`}.`);
      for (const risk of scenario.risks.slice(0, 8)) lines.push(`Risk (${risk.severity}): ${risk.title}`);
    }
    return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n');
  }

  async executeJira(ctx: Ctx, decision: DecisionRecord): Promise<DecisionRecord> {
    if (!decision.jira.requested || decision.jira.status === 'created') return decision;
    const label = `archlens-cr-${decision.id}`;
    try {
      let issueKey = decision.jira.issueKey;
      if (!issueKey) {
        const existing = await this.deps.jira.findIssuesByLabel(ctx.projectKey, label);
        if (existing.length) {
          issueKey = existing[0].key;
        } else {
          const [report, outputs] = await Promise.all([
            this.deps.store.get<ChangeReport>(keys.report(ctx.projectKey, decision.analysisId)),
            this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, decision.analysisId)),
          ]);
          const created = await this.deps.jira.createIssue({
            projectKey: ctx.projectKey,
            issueTypeId: decision.jira.issueTypeId!,
            summary: decision.jira.summary!.slice(0, 250),
            description: this.changeRequestDescription(decision, report, outputs),
            labels: ['archlens', 'scope-change', label],
          });
          issueKey = created.key;
        }
        decision.jira.issueKey = issueKey;
        await this.deps.store.set(keys.decision(ctx.projectKey, decision.id), decision);
      }
      for (const target of decision.jira.linkIssueKeys) {
        if (decision.jira.linked.includes(target)) continue;
        await this.deps.jira.linkIssues({ type: 'Relates', inwardKey: issueKey, outwardKey: target });
        decision.jira.linked.push(target);
        await this.deps.store.set(keys.decision(ctx.projectKey, decision.id), decision);
      }
      await this.deps.jira.setIssueProperty(issueKey, 'archlens-decision', {
        decisionId: decision.id,
        analysisId: decision.analysisId,
        reportId: decision.reportId,
        scenarioId: decision.scenarioId,
      });
      decision.jira.status = 'created';
      decision.jira.error = null;
      await this.deps.store.set(keys.decision(ctx.projectKey, decision.id), decision);
      await this.log(ctx, 'jira.change_request_created', `Change request ${issueKey} created`, { decisionId: decision.id, issueKey });
    } catch (err) {
      decision.jira.status = 'failed';
      decision.jira.error = err instanceof Error ? err.message : 'Jira request failed';
      await this.deps.store.set(keys.decision(ctx.projectKey, decision.id), decision);
      await this.log(ctx, 'jira.change_request_failed', `Change request failed: ${decision.jira.error}`, { decisionId: decision.id });
    }
    return decision;
  }

  private async requireDecision(ctx: Ctx, decisionId: string): Promise<DecisionRecord> {
    const decision = await this.deps.store.get<DecisionRecord>(keys.decision(ctx.projectKey, decisionId));
    if (!decision) throw new WorkflowError('decision_not_found', 'Decision not found.', 404);
    return decision;
  }

  async retryDecisionJira(ctx: Ctx, decisionId: string) {
    return this.executeJira(ctx, await this.requireDecision(ctx, decisionId));
  }

  async recordClientConfirmation(ctx: Ctx, input: { decisionId: string; agreedBy: string; agreedOn: string; words: string }) {
    const decision = await this.requireDecision(ctx, input.decisionId);
    if (decision.outcome !== 'approved') throw new WorkflowError('not_approved', 'Only an approved decision can be confirmed by the client.', 409);
    // one day of slack: the person's local date can be ahead of the server's UTC date
    if (Date.parse(input.agreedOn) > this.deps.clock.now().getTime() + 86_400_000) throw new WorkflowError('future_date', 'The agreement date cannot be in the future.');
    const current = latestConfirmation(decision);
    if (current && current.agreedBy === input.agreedBy && current.agreedOn === input.agreedOn && current.words === input.words) return decision;
    decision.confirmations = [...(decision.confirmations ?? []), { agreedBy: input.agreedBy, agreedOn: input.agreedOn, words: input.words, recordedBy: ctx.accountId, recordedAt: this.now() }];
    await this.deps.store.set(keys.decision(ctx.projectKey, decision.id), decision);
    await this.log(ctx, current ? 'client.confirmation_corrected' : 'client.confirmed', `${current ? 'Corrected the client confirmation' : 'Client confirmation recorded'}: ${input.agreedBy} on ${input.agreedOn}`, { decisionId: decision.id });
    return decision;
  }

  async scopeReceipt(ctx: Ctx, decisionId: string) {
    const project = await this.requireProject(ctx);
    const decision = await this.requireDecision(ctx, decisionId);
    const [analysis, report, outputs] = await Promise.all([
      this.getAnalysisRecord(ctx, decision.analysisId),
      this.deps.store.get<ChangeReport>(keys.report(ctx.projectKey, decision.analysisId)),
      this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, decision.analysisId)),
    ]);
    const scenario = outputs?.scenarios.find((s) => s.id === decision.scenarioId) ?? null;
    const document = receiptDocument({ project: { name: project.name, projectKey: project.projectKey }, generatedAt: this.now(), analysis, decision, report: report ?? null, scenario });
    return { document, text: toPlainText(document) };
  }

  async decisions(ctx: Ctx) {
    const rows = await this.deps.store.listByPrefix<DecisionRecord>(keys.decisionPrefix(ctx.projectKey), 200);
    return rows.map((r) => r.value).sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  }

  async workItems(ctx: Ctx) {
    const project = await this.requireProject(ctx);
    const [issues, issueTypes] = await Promise.all([this.deps.jira.searchIssues(ctx.projectKey, 100), this.deps.jira.listIssueTypes(ctx.projectKey)]);
    return { issues, issueTypes: issueTypes.filter((t) => !t.subtask), requirementLinks: project.requirementLinks, fetchedAt: this.now() };
  }

  private async teamMemberGuard(ctx: Ctx, accountId: string): Promise<ProjectRecord> {
    const project = await this.requireProject(ctx);
    if (!project.teamAccountIds.includes(accountId)) throw new WorkflowError('not_team_member', 'Add this person to the team first.', 409);
    return project;
  }

  async teamAnalytics(ctx: Ctx) {
    const project = await this.requireProject(ctx);
    const [analytics, members] = await Promise.all([this.deps.skills.teamAnalytics(project.teamAccountIds), this.deps.skills.listTeamMembers()]);
    const team = members.filter((m) => project.teamAccountIds.includes(m.account_id));
    return { ...analytics, stale_evidence: staleEvidence(team, this.deps.clock.now()) };
  }

  async requestAssessment(
    ctx: Ctx,
    input: { accountId: string; skills: Array<{ skillName: string; category?: string; requiredLevel?: number }>; title?: string; context?: string; requestId: string },
  ) {
    await this.teamMemberGuard(ctx, input.accountId);
    const result = await this.deps.skills.createAssessment(
      {
        account_id: input.accountId,
        title: input.title,
        context: input.context,
        skills: input.skills.map((s) => ({ skill_name: s.skillName, category: s.category, required_level: s.requiredLevel })),
      },
      `asm-${digest(ctx.projectKey, input.requestId)}`,
    );
    if (!result.replayed) {
      await this.log(ctx, 'assessment.requested', `Requested an assessment on ${input.skills.map((s) => s.skillName).join(', ')}`, { assessmentId: result.assessment.id, accountId: input.accountId });
    }
    return result.assessment;
  }

  async assessments(ctx: Ctx) {
    const project = await this.requireProject(ctx);
    const all = await this.deps.skills.listAssessments();
    return { me: ctx.accountId, assessments: all.filter((a) => project.teamAccountIds.includes(a.account_id)) };
  }

  async getAssessment(ctx: Ctx, id: string) {
    const project = await this.requireProject(ctx);
    const assessment = await this.deps.skills.getAssessment(id);
    if (!project.teamAccountIds.includes(assessment.account_id)) throw new WorkflowError('assessment_not_found', 'Assessment not found.', 404);
    return assessment;
  }

  async submitAssessment(ctx: Ctx, id: string, answers: Record<string, number>) {
    await this.getAssessment(ctx, id);
    const result = await this.deps.skills.submitAssessment(id, answers);
    if (!result.replayed) await this.log(ctx, 'assessment.completed', `Completed an assessment on ${result.assessment.skills.map((s) => s.skill_name).join(', ')}`, { assessmentId: id });
    return result.assessment;
  }

  async startLearningPath(
    ctx: Ctx,
    input: { accountId: string; skillName: string; category?: string; currentCompetency: number; targetCompetency: number; priority?: string; context?: string; rootProblem?: string; requestId: string },
  ) {
    await this.teamMemberGuard(ctx, input.accountId);
    const result = await this.deps.skills.createLearningPath(
      {
        account_id: input.accountId,
        skill_name: input.skillName,
        category: input.category,
        current_competency: input.currentCompetency,
        target_competency: input.targetCompetency,
        priority: input.priority,
        context: input.context,
        root_problem: input.rootProblem,
      },
      `lp-${digest(ctx.projectKey, input.requestId)}`,
    );
    if (!result.replayed) await this.log(ctx, 'learning.path_created', `Created a learning path for ${input.skillName}`, { pathId: result.path.id, accountId: input.accountId });
    return result.path;
  }

  async learningPaths(ctx: Ctx) {
    const project = await this.requireProject(ctx);
    const all = await this.deps.skills.listLearningPaths();
    return { me: ctx.accountId, paths: all.filter((p) => project.teamAccountIds.includes(p.account_id)) };
  }

  async getLearningPath(ctx: Ctx, id: string) {
    const project = await this.requireProject(ctx);
    const path = await this.deps.skills.getLearningPath(id);
    if (!project.teamAccountIds.includes(path.account_id)) throw new WorkflowError('path_not_found', 'Learning path not found.', 404);
    return path;
  }

  async setLearningProgress(ctx: Ctx, id: string, completedNodes: number[]) {
    await this.getLearningPath(ctx, id);
    const path = await this.deps.skills.setLearningProgress(id, completedNodes);
    await this.log(ctx, 'learning.progress', `Updated learning progress for ${path.skill_name} (${path.progress_percent ?? 0}%)`, { pathId: id });
    return path;
  }

  async overview(ctx: Ctx) {
    const project = await this.project(ctx);
    if (!project) {
      const jiraProject = await this.deps.jira.getProject(ctx.projectKey);
      return { connected: false as const, jiraProject };
    }
    const settle = async <T>(p: Promise<T>) => {
      try {
        return { ok: true as const, value: await p };
      } catch (err) {
        return { ok: false as const, error: err instanceof Error ? err.message : 'unavailable' };
      }
    };
    const [ledger, issues, analyses, decisions, activity] = await Promise.all([
      settle(this.deps.archlens.getLedger(ctx.projectKey)),
      settle(this.deps.jira.searchIssues(ctx.projectKey, 100)),
      this.listAnalyses(ctx),
      this.decisions(ctx),
      this.activity(ctx, 8),
    ]);
    const latest = analyses.find((a) => a.status === 'ready' || a.status === 'partial');
    const latestOutputs = latest ? await this.deps.store.get<AnalysisOutputs>(keys.outputs(ctx.projectKey, latest.id)) : undefined;
    const decided = new Set(decisions.map((d) => d.analysisId));
    return {
      connected: true as const,
      project,
      scope: ledger.ok
        ? {
            available: true,
            approved: ledger.value.filter((i) => i.approval_status === 'approved').length,
            needsReview: ledger.value.filter((i) => i.approval_status === 'needs_review').length,
            total: ledger.value.length,
            latestBaseline: latestBaseline(project.baselines) ?? null,
          }
        : { available: false, error: ledger.error },
      jira: issues.ok
        ? { available: true, open: issues.value.filter((i) => i.statusCategory !== 'done').length, total: issues.value.length }
        : { available: false, error: issues.error },
      latestAnalysis: latest ? { record: latest, outputs: latestOutputs ?? null } : null,
      pendingDecisions: analyses.filter((a) => (a.status === 'ready' || a.status === 'partial') && !decided.has(a.id)).map((a) => ({ id: a.id, createdAt: a.createdAt, label: a.incomingLabel })),
      awaitingClient: awaitingClient(decisions).map((d) => ({
        decisionId: d.id,
        analysisId: d.analysisId,
        label: analyses.find((a) => a.id === d.analysisId)?.incomingLabel ?? null,
        decidedAt: d.decidedAt,
      })),
      runningAnalyses: analyses.filter((a) => a.status === 'running').length,
      activity,
    };
  }

  // ---- Rovo / event features: read-only scope check of a Jira issue, client reply, assignee, drift alerts ----

  private checkIssueText(issue: JiraIssue): string {
    return [issue.summary, issue.description].filter(Boolean).join('\n\n').slice(0, 20_000);
  }

  private async sleep(ms: number) {
    if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Compares one Jira issue with the latest baseline without filing anything in the ledger. Resumes across calls. */
  async scopeCheckIssue(ctx: Ctx, issueKey: string, budgetMs = Math.min(this.deps.budgetMs ?? 15_000, 15_000)) {
    const project = await this.requireProject(ctx);
    if (!issueKey.startsWith(`${ctx.projectKey}-`)) throw new WorkflowError('foreign_issue', 'Check issues from this project only.');
    const issue = await this.deps.jira.getIssue(issueKey);
    if (!issue) throw new WorkflowError('issue_not_found', `${issueKey} does not exist or you cannot see it.`, 404);
    const baseline = latestBaseline(project.baselines);
    if (!baseline) throw new WorkflowError('no_baseline', 'Freeze an approved baseline before checking issues against scope.', 409);
    const text = this.checkIssueText(issue);
    if (text.trim().length < 8) return { issueKey, summary: issue.summary, status: 'nothing_to_check' as const, note: 'The issue has no text to compare.' };

    const textDigest = digest(text);
    const key = keys.check(ctx.projectKey, issueKey);
    let record = await this.deps.store.get<ScopeCheckRecord>(key);
    const stale = !record || record.textDigest !== textDigest || record.snapshotId !== baseline.snapshotId || record.status === 'failed';
    if (stale) {
      const res = await this.deps.archlens.createCompareJob(
        ctx.projectKey,
        { snapshot_id: baseline.snapshotId, incoming_text: text, file_candidates: false },
        `chk-${digest(ctx.projectKey, issueKey, textDigest, baseline.snapshotId, record?.status === 'failed' ? this.now() : '')}`,
      );
      record = { issueKey, textDigest, snapshotId: baseline.snapshotId, snapshotVersion: baseline.version, jobId: res.job.id, reportId: null, status: 'running', error: null, startedAt: this.now() };
      await this.deps.store.set(key, record);
    }
    const current = record as ScopeCheckRecord;
    const started = Date.now();
    while (current.status === 'running' && current.jobId) {
      await this.pollCheck(ctx, current);
      if (current.status !== 'running' || Date.now() - started >= budgetMs) break;
      await this.sleep(this.deps.pollMs ?? 1500);
    }
    return this.checkView(ctx, current, issue);
  }

  private async pollCheck(ctx: Ctx, record: ScopeCheckRecord): Promise<void> {
    try {
      const job = await this.deps.archlens.getJob(ctx.projectKey, record.jobId as string);
      if (job.status === 'completed') {
        const reportId = String(job.result_json?.change_report_id ?? '');
        if (!reportId) throw new WorkflowError('report_missing', 'ArchLens finished without a change report.');
        Object.assign(record, { status: 'completed', reportId });
      } else if (job.status === 'failed') {
        Object.assign(record, { status: 'failed', error: job.error_message ?? 'The scope check failed.' });
      }
    } catch (err) {
      Object.assign(record, { status: 'failed', error: err instanceof Error ? err.message : 'The scope check failed.' });
    }
    await this.deps.store.set(keys.check(ctx.projectKey, record.issueKey), record);
  }

  private async checkView(ctx: Ctx, record: ScopeCheckRecord, issue: JiraIssue) {
    const base = { issueKey: record.issueKey, summary: issue.summary, baselineVersion: record.snapshotVersion };
    if (record.status === 'running') return { ...base, status: 'running' as const, next: 'The comparison is still running. Ask again in a few seconds; it resumes where it stopped.' };
    if (record.status === 'failed') return { ...base, status: 'failed' as const, error: record.error ?? 'The scope check failed.', next: 'Ask again to retry.' };
    const report = await this.deps.archlens.getChangeReport(ctx.projectKey, record.reportId as string);
    const findings = report.findings.map((f) => ({
      claim: f.incoming_claim,
      type: f.scope_change_type,
      explanation: f.explanation,
      confidence: f.confidence,
      clientQuote: f.incoming_evidence.quote,
      quoteVerified: f.incoming_evidence.verified,
      agreedRequirements: f.original_requirements.map((r) => ({ id: r.display_id, text: r.description, quotes: r.evidence.map((e) => e.quote).filter(Boolean) })),
    }));
    return {
      ...base,
      status: 'completed' as const,
      verdict: verdictOf(findings.map((f) => f.type)),
      findings,
      note: 'Classified by an AI model and checked by code: cited requirement ids exist in the baseline and quotes are rebuilt from the source. Nothing was written to Jira or the ledger.',
    };
  }

  async transcribeFile(ctx: Ctx, input: { dataBase64: string; format: string }) {
    await this.requireProject(ctx);
    const { text } = await this.deps.archlens.transcribeFile(ctx.projectKey, { data_base64: input.dataBase64, format: input.format });
    return { text };
  }

  async draftClientReply(ctx: Ctx, input: { analysisId: string; language: 'english' | 'hinglish'; stance?: string }) {
    await this.requireProject(ctx);
    const record = await this.getAnalysisRecord(ctx, input.analysisId);
    if (!record.reportId) throw new WorkflowError('analysis_not_ready', 'The scope comparison has not finished yet; try again in a moment.', 409);
    const reply = await this.deps.archlens.draftClientReply(ctx.projectKey, record.reportId, { language: input.language, stance: input.stance });
    await this.log(ctx, 'reply.drafted', `Drafted a ${input.language} reply to the client for "${record.incomingLabel ?? record.id}"`, { analysisId: record.id });
    return { analysisId: record.id, language: reply.language, draft: reply.draft, note: reply.note };
  }

  /** Ranks the delivery team on the given skills, or on the skills an analysis needs, from recorded evidence only. */
  async suggestAssignee(ctx: Ctx, input: { skills?: string[]; analysisId?: string }) {
    const project = await this.requireProject(ctx);
    if (!project.teamAccountIds.length) throw new WorkflowError('no_team', 'Pick the delivery team in ArchLens first.', 409);
    let skills = (input.skills ?? []).map((s) => s.trim()).filter(Boolean);
    if (!skills.length && input.analysisId) {
      await this.getAnalysisRecord(ctx, input.analysisId);
      const capability = await this.deps.store.get<CapabilityResult>(keys.capability(ctx.projectKey, input.analysisId));
      skills = capability?.required.skills.map((s) => s.name) ?? [];
    }
    if (!skills.length) throw new WorkflowError('no_skills', 'Give the skills needed, or an analysis that already lists them.', 400);
    const analytics = await this.deps.skills.teamAnalytics(project.teamAccountIds);
    return { requestedSkills: skills, ...suggestAssignees(analytics, skills.slice(0, 15)) };
  }

  /** Jira "issue created" event: check the new issue against the baseline and keep an alert in ArchLens if it drifts. */
  async onIssueCreated(projectKey: string, issueKey: string): Promise<{ action: 'ignored' | 'checked' | 'pending'; reason?: string }> {
    const ctx: Ctx = { projectKey, accountId: 'system:scope-drift' };
    const project = await this.project(ctx);
    if (!project) return { action: 'ignored', reason: 'project_not_connected' };
    if (!latestBaseline(project.baselines)) return { action: 'ignored', reason: 'no_baseline' };
    if (await this.deps.store.get(keys.check(projectKey, issueKey))) return { action: 'ignored', reason: 'already_checked' };
    const issue = await this.deps.jira.getIssue(issueKey);
    if (!issue) return { action: 'ignored', reason: 'issue_not_found' };
    if (issue.labels.includes('archlens') || issue.summary.startsWith('Scope change:')) return { action: 'ignored', reason: 'created_by_archlens' };
    const view = await this.scopeCheckIssue(ctx, issueKey, this.deps.eventBudgetMs ?? 35_000);
    if (view.status === 'running') return { action: 'pending' };
    if (view.status !== 'completed') return { action: 'ignored', reason: view.status };
    await this.saveAlertIfDrift(ctx, issue, view);
    return { action: 'checked' };
  }

  private async saveAlertIfDrift(ctx: Ctx, issue: JiraIssue, view: Awaited<ReturnType<Workflow['scopeCheckIssue']>>) {
    if (view.status !== 'completed' || view.verdict === 'in_scope') return;
    const alert: ScopeAlertRecord = {
      issueKey: issue.key,
      summary: issue.summary,
      createdAt: this.now(),
      baselineVersion: view.baselineVersion,
      verdict: view.verdict,
      findings: view.findings
        .filter((f) => f.type !== 'unchanged')
        .map((f) => ({ claim: f.claim, type: f.type as ScopeAlertFinding['type'], relatedRequirements: f.agreedRequirements.map((r) => r.id), clientQuote: f.clientQuote })),
      dismissed: false,
    };
    await this.deps.store.set(keys.alert(ctx.projectKey, issue.key), alert);
    await this.log(ctx, 'drift.flagged', `${issue.key} may change the approved scope (${view.verdict.replace('_', ' ')})`, { issueKey: issue.key });
  }

  /** Alerts for the project; checks that were still running when the event ended are finished here. */
  async scopeAlerts(ctx: Ctx) {
    await this.requireProject(ctx);
    const pending = await this.deps.store.listByPrefix<ScopeCheckRecord>(keys.checkPrefix(ctx.projectKey), 50);
    for (const { value } of pending.filter((p) => p.value.status === 'running')) {
      const issue = await this.deps.jira.getIssue(value.issueKey);
      if (!issue) continue;
      const view = await this.scopeCheckIssue({ ...ctx, accountId: 'system:scope-drift' }, value.issueKey, 0);
      await this.saveAlertIfDrift(ctx, issue, view);
    }
    const rows = await this.deps.store.listByPrefix<ScopeAlertRecord>(keys.alertPrefix(ctx.projectKey), 100);
    return rows.map((r) => r.value).filter((a) => !a.dismissed).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async dismissScopeAlert(ctx: Ctx, issueKey: string) {
    await this.requireProject(ctx);
    const alert = await this.deps.store.get<ScopeAlertRecord>(keys.alert(ctx.projectKey, issueKey));
    if (!alert) throw new WorkflowError('alert_not_found', 'Alert not found.', 404);
    await this.deps.store.set(keys.alert(ctx.projectKey, issueKey), { ...alert, dismissed: true });
    await this.log(ctx, 'drift.dismissed', `Dismissed the scope alert for ${issueKey}`, { issueKey });
    return { dismissed: true };
  }
}
