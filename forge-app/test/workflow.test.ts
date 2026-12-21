import { describe, expect, it } from 'vitest';
import { MockJira } from '../src/adapters/local/mockJira';
import { MemoryStorage } from '../src/adapters/local/storage';
import { buildWorkflow } from '../src/app/container';
import { dispatch } from '../src/app/resolvers';
import type { Ctx } from '../src/app/workflow';
import { ArchLensClient, RemoteError } from '../src/remote/clients';
import { FakeRemotes } from './fakeRemotes';

const ctx: Ctx = { projectKey: 'PAY', accountId: 'mock-asha' };

async function setup() {
  const jira = new MockJira();
  const store = new MemoryStorage();
  const remotes = new FakeRemotes();
  let t = Date.parse('2026-12-21T10:00:00Z');
  const wf = buildWorkflow({ jira, store, transport: remotes, clock: { now: () => new Date((t += 1000)) }, budgetMs: 5000 });
  return { jira, store, remotes, wf };
}

async function baseline(wf: Awaited<ReturnType<typeof setup>>['wf']) {
  await wf.connectProject(ctx, {});
  const doc = await wf.addScopeDocument(ctx, { text: 'Timeline 8 weeks. UPI payment needed.', label: 'Kickoff notes', requestId: 'doc-request-1' });
  await wf.scopeJob(ctx, doc.job.id);
  for (const item of (await wf.ledger(ctx)).items) await wf.setApproval(ctx, item.id, 'approved');
  return wf.freezeBaseline(ctx, { label: 'Baseline v1', requestId: 'freeze-request-1' });
}

async function untilDone(wf: Awaited<ReturnType<typeof setup>>['wf'], id: string) {
  let view = await wf.advance(ctx, id);
  for (let i = 0; i < 5 && view.analysis.status === 'running'; i += 1) view = await wf.advance(ctx, id);
  return view;
}

describe('workflow', () => {
  it('runs the full scope-to-decision flow and creates exactly one Jira change request', async () => {
    const { wf, jira, remotes } = await setup();
    await baseline(wf);
    await wf.setTeam(ctx, ['mock-asha', 'mock-ben']);
    const started = await wf.startAnalysis(ctx, { incomingText: 'Add a payment gateway. Timeline ab 12 weeks kar do.', requestId: 'analysis-request-1' });
    expect(started.analysis.snapshotVersion).toBe(1);
    const view = await untilDone(wf, started.analysis.id);
    expect(view.analysis.status).toBe('ready');
    expect(view.report?.findings).toHaveLength(3);
    expect(view.capability?.coverage.summary.required_skills).toBe(3);
    expect(view.outputs?.scenarios.map((s) => s.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(remotes.callsTo('capability-jobs')[0].idempotencyKey).toBe(`cap-${started.analysis.id}-1`);

    const updated = await wf.updateAssumptions(ctx, view.analysis.id, { effortDays: { F1: 10, F2: 1 }, capacityDaysPerWeek: 5 });
    expect(updated.outputs?.impact.delivery.weeks.value).toBe(2.2);

    const decision = await wf.recordDecision(ctx, {
      analysisId: view.analysis.id,
      scenarioId: 'C',
      outcome: 'approved',
      notes: 'Phase the payment work.',
      requestId: 'decision-request-1',
      changeRequest: { issueTypeId: '10001', summary: 'Scope change: payment gateway and 12 week timeline', linkIssueKeys: ['PAY-6'] },
    });
    expect(decision.jira.status).toBe('created');
    expect(decision.jira.linked).toEqual(['PAY-6']);
    const issueKey = decision.jira.issueKey!;
    expect(jira.property(issueKey, 'archlens-decision')).toMatchObject({ decisionId: decision.id, analysisId: view.analysis.id, scenarioId: 'C' });
    expect(String(jira.property(issueKey, 'description'))).toContain('Client said: "Timeline ab 12 weeks kar do."');

    const replay = await wf.recordDecision(ctx, { analysisId: view.analysis.id, scenarioId: 'C', outcome: 'approved', notes: 'x', requestId: 'decision-request-1', changeRequest: { issueTypeId: '10001', summary: 'dup', linkIssueKeys: [] } });
    expect(replay.id).toBe(decision.id);
    expect((await jira.searchIssues('PAY')).filter((i) => i.labels.includes(`archlens-cr-${decision.id}`))).toHaveLength(1);

    const log = await wf.activity(ctx, 100);
    expect(log.map((a) => a.type)).toEqual(expect.arrayContaining(['project.connected', 'scope.baseline_frozen', 'analysis.ready', 'decision.recorded', 'jira.change_request_created']));
    expect(log.find((a) => a.type === 'jira.change_request_created')?.refs).toMatchObject({ decisionId: decision.id, issueKey });
  });

  it('keeps the ArchLens result when AdiVirtus fails, then recovers on retry', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    remotes.failNext.capability = 'OpenAI unavailable';
    const start = await wf.startAnalysis(ctx, { incomingText: 'Add credit cards', requestId: 'analysis-request-2' });
    let view = await untilDone(wf, start.analysis.id);
    expect(view.analysis.status).toBe('partial');
    expect(view.report?.id).toBe('rpt_test1');
    expect(view.outputs?.impact.skills.coverageRatio.kind).toBe('unknown');
    expect(view.analysis.stages.capability.error?.message).toContain('OpenAI unavailable');
    view = await wf.retryStage(ctx, start.analysis.id, 'capability');
    view = await untilDone(wf, start.analysis.id);
    expect(view.analysis.status).toBe('ready');
    expect(remotes.callsTo('capability-jobs').filter((c) => c.method === 'POST').map((c) => c.idempotencyKey)).toEqual([`cap-${start.analysis.id}-1`, `cap-${start.analysis.id}-2`]);
  });

  it('marks the analysis failed when ArchLens is down and retries with a new key', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    remotes.failNext.createCompareHttp = 'database locked';
    const start = await wf.startAnalysis(ctx, { incomingText: 'Add credit cards', requestId: 'analysis-request-3' });
    expect(start.analysis.status).toBe('failed');
    expect(start.analysis.stages.scope.error).toMatchObject({ code: 'InternalError', retryable: true });
    expect(start.analysis.stages.capability.status).toBe('pending');
    const view = await wf.retryStage(ctx, start.analysis.id, 'scope');
    const done = await untilDone(wf, view.analysis.id);
    expect(done.analysis.status).toBe('ready');
  });

  it('starting the same analysis twice returns the same record', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    const a = await wf.startAnalysis(ctx, { incomingText: 'Add credit cards', requestId: 'analysis-request-4' });
    const b = await wf.startAnalysis(ctx, { incomingText: 'Different text', requestId: 'analysis-request-4' });
    expect(b.analysis.id).toBe(a.analysis.id);
    expect(b.analysis.incomingText).toBe('Add credit cards');
    expect(remotes.callsTo('compare-jobs').filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('records a failed Jira request and completes it on retry without duplicating', async () => {
    const { wf, jira } = await setup();
    await baseline(wf);
    const start = await wf.startAnalysis(ctx, { incomingText: 'x', requestId: 'analysis-request-5' });
    const view = await untilDone(wf, start.analysis.id);
    const original = jira.linkIssues.bind(jira);
    jira.linkIssues = async () => {
      throw new Error('Jira returned HTTP 500 while trying to link');
    };
    const failed = await wf.recordDecision(ctx, { analysisId: view.analysis.id, scenarioId: 'D', outcome: 'approved', notes: '', requestId: 'decision-request-5', changeRequest: { issueTypeId: '10001', summary: 'Deferred change request', linkIssueKeys: ['PAY-5'] } });
    expect(failed.jira.status).toBe('failed');
    expect(failed.jira.issueKey).not.toBeNull();
    jira.linkIssues = original;
    const retried = await wf.retryDecisionJira(ctx, failed.id);
    expect(retried.jira.status).toBe('created');
    expect(retried.jira.issueKey).toBe(failed.jira.issueKey);
    expect((await jira.searchIssues('PAY')).filter((i) => i.summary === 'Deferred change request')).toHaveLength(1);
  });

  it('rejects decisions before the analysis is ready and refuses foreign issue keys', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    remotes.failNext.createCompareHttp = 'down';
    const start = await wf.startAnalysis(ctx, { incomingText: 'x', requestId: 'analysis-request-6' });
    await expect(wf.recordDecision(ctx, { analysisId: start.analysis.id, scenarioId: 'A', outcome: 'approved', notes: '', requestId: 'decision-request-6' })).rejects.toMatchObject({ code: 'analysis_not_ready' });
    await expect(wf.linkRequirement(ctx, { requirementId: 'itm_upi', issueKey: 'OTHER-1' })).rejects.toMatchObject({ code: 'foreign_issue' });
    await expect(wf.linkRequirement(ctx, { requirementId: 'itm_upi', issueKey: 'PAY-999' })).rejects.toMatchObject({ code: 'issue_not_found' });
  });

  it('requires a baseline and a connected project', async () => {
    const { wf } = await setup();
    await expect(wf.startAnalysis(ctx, { incomingText: 'x', requestId: 'analysis-request-7' })).rejects.toMatchObject({ code: 'project_not_connected' });
    await wf.connectProject(ctx, {});
    await expect(wf.startAnalysis(ctx, { incomingText: 'x', requestId: 'analysis-request-7' })).rejects.toMatchObject({ code: 'no_baseline' });
  });

  it('only accepts team members who are assignable in the project', async () => {
    const { wf } = await setup();
    await wf.connectProject(ctx, {});
    await expect(wf.setTeam(ctx, ['someone-else'])).rejects.toMatchObject({ code: 'unknown_users' });
    await expect(wf.rateSkills(ctx, 'mock-ben', [{ skillName: 'Python', competency: 60 }])).rejects.toMatchObject({ code: 'not_team_member' });
  });
});

describe('assessments, learning paths and analytics', () => {
  it('only lets team members be assessed, replays requests, and hides assessments of people outside the team', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    await wf.setTeam(ctx, ['mock-asha']);
    const input = { accountId: 'mock-asha', skills: [{ skillName: 'Payment Systems', requiredLevel: 80 }], context: 'Payment change', requestId: 'asm-request-1' };
    await expect(wf.requestAssessment(ctx, { ...input, accountId: 'mock-ben', requestId: 'asm-request-2' })).rejects.toMatchObject({ code: 'not_team_member' });
    const first = await wf.requestAssessment(ctx, input);
    const again = await wf.requestAssessment(ctx, input);
    expect(again.id).toBe(first.id);
    expect(remotes.callsTo('/assessments').filter((c) => c.method === 'POST')).toHaveLength(2);
    expect((await wf.assessments(ctx)).assessments).toHaveLength(1);
    const taken = await wf.submitAssessment(ctx, first.id, { 'q-1': 1 });
    expect(taken.status).toBe('submitted');
    expect((await wf.activity(ctx, 20)).filter((a) => a.type === 'assessment.completed')).toHaveLength(1);
    await wf.setTeam(ctx, []);
    expect((await wf.assessments(ctx)).assessments).toHaveLength(0);
    await expect(wf.getAssessment(ctx, first.id)).rejects.toMatchObject({ code: 'assessment_not_found' });
  });

  it('creates a learning path once per request and tracks progress', async () => {
    const { wf } = await setup();
    await baseline(wf);
    await wf.setTeam(ctx, ['mock-ben']);
    const input = { accountId: 'mock-ben', skillName: 'Financial Regulations', currentCompetency: 20, targetCompetency: 75, requestId: 'lp-request-1' };
    const path = await wf.startLearningPath(ctx, input);
    expect((await wf.startLearningPath(ctx, input)).id).toBe(path.id);
    expect((await wf.learningPaths(ctx)).paths).toHaveLength(1);
    const progressed = await wf.setLearningProgress(ctx, path.id, [1]);
    expect(progressed.completed_nodes).toEqual([1]);
    await expect(wf.startLearningPath(ctx, { ...input, accountId: 'mock-asha', requestId: 'lp-request-2' })).rejects.toMatchObject({ code: 'not_team_member' });
  });

  it('validates assessment and learning payloads before they reach the workflow', async () => {
    const { wf } = await setup();
    await baseline(wf);
    const bad = [
      ['requestAssessment', { accountId: 'x', skills: [], requestId: 'asm-request-9' }],
      ['submitAssessment', { assessmentId: 'not-a-uuid', answers: {} }],
      ['submitAssessment', { assessmentId: '00000000-0000-4000-8000-000000000001', answers: { q: 7 } }],
      ['startLearningPath', { accountId: 'x', skillName: 'S', currentCompetency: 80, targetCompetency: 70, requestId: 'lp-request-9' }],
      ['setLearningProgress', { pathId: '00000000-0000-4000-9000-000000000001', completedNodes: [0] }],
    ] as const;
    for (const [name, payload] of bad) {
      const result = await dispatch(wf, name, ctx, payload);
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('invalid_input');
    }
  });

  it('asks for analytics of the project team only', async () => {
    const { wf, remotes } = await setup();
    await baseline(wf);
    await wf.setTeam(ctx, ['mock-asha', 'mock-ben']);
    await wf.teamAnalytics(ctx);
    expect(remotes.callsTo('team-analytics')[0].path).toContain(encodeURIComponent('mock-asha,mock-ben'));
  });
});

describe('resolver dispatch', () => {
  it('validates input and requires platform context', async () => {
    const { wf } = await setup();
    expect(await dispatch(wf, 'overview', null, {})).toMatchObject({ ok: false, error: { code: 'no_context' } });
    expect(await dispatch(wf, 'nope', ctx, {})).toMatchObject({ ok: false, error: { code: 'unknown_handler' } });
    const bad = await dispatch(wf, 'rateSkills', ctx, { accountId: 'mock-ben', skills: [{ skillName: 'Python', competency: 150 }] });
    expect(bad).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    const extra = await dispatch(wf, 'setApproval', ctx, { itemId: 'x', approval: 'approved', projectKey: 'OTHER' });
    expect(extra).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    const overview = await dispatch(wf, 'overview', ctx, {});
    expect(overview).toMatchObject({ ok: true, data: { connected: false } });
  });
});

describe('remote clients', () => {
  it('maps errors and rejects contract mismatches', async () => {
    const client = new ArchLensClient({ request: async () => ({ status: 503, body: { detail: { error_code: 'OllamaUnavailable', message: 'down' } } }) });
    await expect(client.getLedger('PAY')).rejects.toMatchObject({ code: 'OllamaUnavailable', retryable: true });
    const odd = new ArchLensClient({ request: async () => ({ status: 200, body: [{ unexpected: true }] }) });
    await expect(odd.getLedger('PAY')).rejects.toMatchObject({ code: 'contract_mismatch' });
    const unreachable = new ArchLensClient({ request: async () => { throw new Error('ECONNREFUSED'); } });
    const err = await unreachable.getLedger('PAY').catch((e) => e);
    expect(err).toBeInstanceOf(RemoteError);
    expect(err.retryable).toBe(true);
  });
});
