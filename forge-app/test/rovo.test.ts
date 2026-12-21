import { describe, expect, it } from 'vitest';
import { MockJira } from '../src/adapters/local/mockJira';
import { MemoryStorage } from '../src/adapters/local/storage';
import { actionSchemas } from '../src/app/actions';
import { buildWorkflow } from '../src/app/container';
import type { Ctx } from '../src/app/workflow';
import { suggestAssignees } from '../src/domain/assign';
import { FakeRemotes } from './fakeRemotes';

const ctx: Ctx = { projectKey: 'PAY', accountId: 'mock-asha' };

function setup() {
  const jira = new MockJira();
  const store = new MemoryStorage();
  const remotes = new FakeRemotes();
  let t = Date.parse('2026-12-21T10:00:00Z');
  const wf = buildWorkflow({ jira, store, transport: remotes, clock: { now: () => new Date((t += 1000)) }, budgetMs: 5000, eventBudgetMs: 5000, pollMs: 0 });
  return { jira, store, remotes, wf };
}

async function baseline(wf: ReturnType<typeof setup>['wf']) {
  await wf.connectProject(ctx, {});
  const doc = await wf.addScopeDocument(ctx, { text: 'Timeline 8 weeks. UPI payment needed.', label: 'Kickoff notes', requestId: 'doc-request-1' });
  await wf.scopeJob(ctx, doc.job.id);
  for (const item of (await wf.ledger(ctx)).items) await wf.setApproval(ctx, item.id, 'approved');
  await wf.freezeBaseline(ctx, { label: 'Baseline v1', requestId: 'freeze-request-1' });
}

const newIssue = (jira: MockJira, summary: string, description: string, labels: string[] = []) =>
  jira.createIssue({ projectKey: 'PAY', issueTypeId: '10001', summary, description, labels });

const member = (id: string, name: string) => ({ account_id: id, display_name: name, evidence_points: 1, average_competency: null, strongest: null });
const heat = (name: string, cells: Record<string, number | null>) => ({ skill_key: name.toLowerCase(), name, category: 'technical', cells, best: 0, average: 0, assessed_by: 0, proficient_members: [] });
const analytics = (members: any[], heatmap: any[]) => ({ members, heatmap, distribution: [], critical_gaps: [], categories: [], without_evidence: [], unknown_members: [], gap_threshold: 70, evidence_points: 3 });

describe('suggestAssignees', () => {
  const team = analytics(
    [member('a', 'Asha'), member('b', 'Ben'), member('c', 'Chen')],
    [heat('API Development', { a: 88, b: 55, c: null }), heat('Payment Systems', { a: null, b: 50, c: 28 }), heat('Software Testing', { a: 75, b: null, c: null })],
  );

  it('ranks by recorded level, keeps unknown unknown and warns about single points of failure', () => {
    const r = suggestAssignees(team as any, ['api development', 'Software Testing']);
    expect(r.skills[0].ranking.map((p) => p.displayName)).toEqual(['Asha', 'Ben']);
    expect(r.skills[0].unknownPeople).toEqual(['Chen']);
    expect(r.recommendation?.displayName).toBe('Asha');
    expect(r.recommendation?.proficientIn).toEqual(['API Development', 'Software Testing']);
    expect(r.caveats.join(' ')).toMatch(/only proficient person/);
  });

  it('recommends nobody when nobody is proficient, and reports skills nobody was rated on', () => {
    const r = suggestAssignees(team as any, ['Payment Systems', 'WhatsApp Integration']);
    expect(r.recommendation).toBeNull();
    expect(r.skills[1].matchedSkill).toBeNull();
    expect(r.caveats.join(' ')).toMatch(/Nobody is proficient/);
    expect(r.caveats.join(' ')).toMatch(/"WhatsApp Integration"/);
  });
});

describe('scope check of a Jira issue', () => {
  it('is read-only (no ledger candidates), is idempotent, and resumes a slow check', async () => {
    const { wf, jira, remotes } = setup();
    await baseline(wf);
    const issue = await newIssue(jira, 'Add loyalty points', 'Client also wants loyalty points and referral rewards.');
    const first = await wf.scopeCheckIssue(ctx, issue.key, 0);
    expect(first.status).toBe('running');
    const create = remotes.calls.filter((c) => c.path.endsWith('/compare-jobs'));
    expect(create).toHaveLength(1);
    expect(create[0].body.file_candidates).toBe(false);
    expect(create[0].body.incoming_text).toContain('loyalty points');

    const done = await wf.scopeCheckIssue(ctx, issue.key, 0);
    expect(done.status).toBe('completed');
    expect(remotes.calls.filter((c) => c.path.endsWith('/compare-jobs'))).toHaveLength(1);
    if (done.status === 'completed') {
      expect(['new_scope', 'contradicts_scope', 'unclear']).toContain(done.verdict);
      expect(done.findings.length).toBeGreaterThan(0);
    }
  });

  it('refuses foreign issues, missing baselines and empty issues', async () => {
    const { wf, jira } = setup();
    await wf.connectProject(ctx, {});
    const issue = await newIssue(jira, 'Add loyalty points', 'Something to compare.');
    await expect(wf.scopeCheckIssue(ctx, issue.key)).rejects.toMatchObject({ code: 'no_baseline' });
    await baseline(wf);
    await expect(wf.scopeCheckIssue(ctx, 'OTHER-1')).rejects.toMatchObject({ code: 'foreign_issue' });
    const empty = await newIssue(jira, 'x', '');
    expect((await wf.scopeCheckIssue(ctx, empty.key)).status).toBe('nothing_to_check');
  });
});

describe('scope drift detector', () => {
  it('flags drift once, never touches Jira, skips ArchLens-made issues and can be dismissed', async () => {
    const { wf, jira } = setup();
    await baseline(wf);
    const before = (await jira.searchIssues('PAY', 100)).length;
    const own = await newIssue(jira, 'Scope change: something', 'Created by the app.', ['archlens']);
    expect(await wf.onIssueCreated('PAY', own.key)).toEqual({ action: 'ignored', reason: 'created_by_archlens' });

    const issue = await newIssue(jira, 'Add loyalty points', 'Client also wants loyalty points and referral rewards.');
    expect((await wf.onIssueCreated('PAY', issue.key)).action).toBe('checked');
    expect(await wf.onIssueCreated('PAY', issue.key)).toEqual({ action: 'ignored', reason: 'already_checked' });
    expect((await jira.searchIssues('PAY', 100)).length).toBe(before + 2);

    const alerts = await wf.scopeAlerts(ctx);
    expect(alerts.map((a) => a.issueKey)).toEqual([issue.key]);
    expect(alerts[0].findings.length).toBeGreaterThan(0);
    await wf.dismissScopeAlert(ctx, issue.key);
    expect(await wf.scopeAlerts(ctx)).toEqual([]);
  });

  it('ignores projects that are not connected or have no baseline', async () => {
    const { wf, jira } = setup();
    const issue = await newIssue(jira, 'Something new', 'Some description here.');
    expect(await wf.onIssueCreated('PAY', issue.key)).toEqual({ action: 'ignored', reason: 'project_not_connected' });
    await wf.connectProject(ctx, {});
    expect(await wf.onIssueCreated('PAY', issue.key)).toEqual({ action: 'ignored', reason: 'no_baseline' });
  });
});

describe('client reply and assignee through the workflow', () => {
  it('drafts a reply for a finished analysis in the chosen language and refuses an unfinished one', async () => {
    const { wf } = setup();
    await baseline(wf);
    const started = await wf.startAnalysis(ctx, { incomingText: 'Add a payment gateway.', requestId: 'analysis-request-1' });
    await expect(wf.draftClientReply(ctx, { analysisId: started.analysis.id, language: 'english' })).rejects.toMatchObject({ code: 'analysis_not_ready' });
    let view = await wf.advance(ctx, started.analysis.id);
    for (let i = 0; i < 5 && view.analysis.status === 'running'; i += 1) view = await wf.advance(ctx, started.analysis.id);
    const reply = await wf.draftClientReply(ctx, { analysisId: started.analysis.id, language: 'hinglish', stance: 'milestones' });
    expect(reply.draft).toContain('hinglish');
  });

  it('suggests an assignee from the team analytics', async () => {
    const { wf, remotes } = setup();
    await baseline(wf);
    await wf.setTeam(ctx, ['mock-asha', 'mock-ben']);
    remotes.analytics = analytics([member('mock-asha', 'Asha'), member('mock-ben', 'Ben')], [heat('API Development', { 'mock-asha': 90, 'mock-ben': 40 })]);
    const r = await wf.suggestAssignee(ctx, { skills: ['API Development'] });
    expect(r.recommendation?.displayName).toBe('Asha');
    await expect(wf.suggestAssignee(ctx, {})).rejects.toMatchObject({ code: 'no_skills' });
  });
});

describe('Rovo action inputs', () => {
  it('turns a comma separated skills string into a list and validates issue keys', () => {
    expect(actionSchemas.suggestAssignee.parse({ projectKey: 'PAY', skills: 'API Development, Payment Systems ,' }).skills).toEqual(['API Development', 'Payment Systems']);
    expect(actionSchemas.checkIssueScope.safeParse({ projectKey: 'PAY', issueKey: 'PAY-12' }).success).toBe(true);
    expect(actionSchemas.checkIssueScope.safeParse({ projectKey: 'PAY', issueKey: 'drop table' }).success).toBe(false);
    expect(actionSchemas.draftClientReply.parse({ projectKey: 'PAY', analysisId: 'an-1' }).language).toBe('english');
  });
});
