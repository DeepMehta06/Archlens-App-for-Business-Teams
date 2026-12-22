import { describe, expect, it } from 'vitest';
import { MockJira } from '../src/adapters/local/mockJira';
import { MemoryStorage } from '../src/adapters/local/storage';
import { buildWorkflow } from '../src/app/container';
import type { DecisionRecord } from '../src/app/records';
import { dispatch } from '../src/app/resolvers';
import type { Ctx } from '../src/app/workflow';
import { fileName } from '../src/domain/document';
import { awaitingClient, backupPlans, questionMessage, staleEvidence } from '../src/domain/followup';
import type { TeamAnalytics, TeamMemberRecord } from '../src/remote/clients';
import { FakeRemotes } from './fakeRemotes';

const ctx: Ctx = { projectKey: 'PAY', accountId: 'mock-asha' };

async function decided(outcome: DecisionRecord['outcome'] = 'approved') {
  const remotes = new FakeRemotes();
  let t = Date.parse('2026-12-21T10:00:00Z');
  const wf = buildWorkflow({ jira: new MockJira(), store: new MemoryStorage(), transport: remotes, clock: { now: () => new Date((t += 1000)) }, budgetMs: 5000 });
  await wf.connectProject(ctx, {});
  const doc = await wf.addScopeDocument(ctx, { text: 'Timeline 8 weeks. UPI payment needed.', label: 'Kickoff', requestId: 'doc-request-1' });
  await wf.scopeJob(ctx, doc.job.id);
  for (const item of (await wf.ledger(ctx)).items) await wf.setApproval(ctx, item.id, 'approved');
  await wf.freezeBaseline(ctx, { requestId: 'freeze-request-1' });
  let view = await wf.startAnalysis(ctx, { incomingText: 'Timeline ab 12 weeks kar do.', label: 'WhatsApp 21 Dec', requestId: 'analysis-request-1' });
  for (let i = 0; i < 5 && view.analysis.status === 'running'; i += 1) view = await wf.advance(ctx, view.analysis.id);
  await wf.updateAssumptions(ctx, view.analysis.id, { effortDays: { F1: 10 }, capacityDaysPerWeek: 5 });
  const decision = await wf.recordDecision(ctx, { analysisId: view.analysis.id, scenarioId: 'C', outcome, notes: 'INTERNAL: margin is thin', requestId: 'decision-request-1' });
  return { wf, decision, analysisId: view.analysis.id };
}

const reply = { agreedBy: 'R. Mehta', agreedOn: '2026-12-21', words: 'ok go ahead with phase 1' };

describe('client confirmation', () => {
  it('keeps an approved decision waiting until the reply is recorded, and keeps earlier entries on correction', async () => {
    const { wf, decision, analysisId } = await decided();
    let overview: any = await wf.overview(ctx);
    expect(overview.awaitingClient).toEqual([{ decisionId: decision.id, analysisId, label: 'WhatsApp 21 Dec', decidedAt: decision.decidedAt }]);

    await wf.recordClientConfirmation(ctx, { decisionId: decision.id, ...reply });
    const repeated = await wf.recordClientConfirmation(ctx, { decisionId: decision.id, ...reply });
    expect(repeated.confirmations).toHaveLength(1);
    overview = await wf.overview(ctx);
    expect(overview.awaitingClient).toEqual([]);

    const corrected = await wf.recordClientConfirmation(ctx, { decisionId: decision.id, ...reply, words: 'ok, phase 1 only' });
    expect(corrected.confirmations?.map((c) => c.words)).toEqual([reply.words, 'ok, phase 1 only']);
  });

  it('refuses a reply on an unapproved decision, a future date and an invalid payload', async () => {
    const rejected = await decided('rejected');
    await expect(rejected.wf.recordClientConfirmation(ctx, { decisionId: rejected.decision.id, ...reply })).rejects.toMatchObject({ code: 'not_approved' });
    const approved = await decided();
    await expect(approved.wf.recordClientConfirmation(ctx, { decisionId: approved.decision.id, ...reply, agreedOn: '2027-03-01' })).rejects.toMatchObject({ code: 'future_date' });
    for (const bad of [{ agreedOn: '2026-02-30' }, { words: '   ' }, { agreedBy: '' }]) {
      const res = await dispatch(approved.wf, 'recordClientConfirmation', ctx, { decisionId: approved.decision.id, ...reply, ...bad });
      expect(res).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    }
  });

  it('treats only the latest decision on an analysis as open', () => {
    const base = { analysisId: 'a', outcome: 'approved', decidedAt: '2026-12-20T00:00:00Z' } as DecisionRecord;
    const later = { ...base, id: 'later', outcome: 'rejected', decidedAt: '2026-12-21T00:00:00Z' } as DecisionRecord;
    expect(awaitingClient([{ ...base, id: 'first' }, later])).toEqual([]);
  });
});

describe('scope receipt', () => {
  it('contains the agreed wording, the request, the plan and the assumptions, without internal notes', async () => {
    const { wf, decision } = await decided();
    const { text } = await wf.scopeReceipt(ctx, decision.id);
    expect(text).toContain('Original agreement (baseline v1)');
    expect(text.startsWith('ArchLens | ')).toBe(true);
    expect(text).toContain('Timeline ab 12 weeks kar do.');
    expect(text).toContain('Plan C:');
    expect(text).toContain('Team capacity: 5 day(s) per week');
    expect(text).toContain('Awaiting your confirmation.');
    expect(text).not.toContain('INTERNAL');

    await wf.recordClientConfirmation(ctx, { decisionId: decision.id, ...reply });
    const after = await wf.scopeReceipt(ctx, decision.id);
    expect(after.text).toContain('Confirmed by R. Mehta on 2026-12-21.');
    expect(after.text).toContain(`"${reply.words}"`);
    expect(after.document.audience).toBe('client');
    expect(fileName(after.document)).toMatch(/^ArchLens_PAY_scope-change-record_\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it('does not reveal a decision from another project', async () => {
    const { wf, decision } = await decided();
    await expect(wf.scopeReceipt({ ...ctx, projectKey: 'OTHER' }, decision.id)).rejects.toMatchObject({ code: 'project_not_connected' });
  });
});

describe('question message', () => {
  it('numbers the questions with high priority first', () => {
    const text = questionMessage([{ question: 'Which currency?', priority: 'low' }, { question: 'Who signs off?', priority: 'high' }]);
    expect(text).toContain('1. Who signs off?\n2. Which currency?');
  });
});

describe('backup plans', () => {
  const analytics = (cells: Record<string, number | null>) =>
    ({
      gap_threshold: 70,
      members: [
        { account_id: 'a', display_name: 'Asha' },
        { account_id: 'b', display_name: 'Ben' },
        { account_id: 'c', display_name: 'Chen' },
      ],
      heatmap: [{ name: 'Python', category: 'technical_skills', cells }],
      critical_gaps: [{ kind: 'single_point_of_failure', skill: 'Python', category: 'technical_skills', best: 90, detail: '' }],
    }) as unknown as TeamAnalytics;

  it('proposes the highest recorded colleague and never someone without evidence', () => {
    const [plan] = backupPlans(analytics({ a: 90, b: 40, c: null }));
    expect(plan.holder.displayName).toBe('Asha');
    expect(plan.candidate?.displayName).toBe('Ben');
    expect(plan.notAssessed).toEqual(['Chen']);
    expect(backupPlans(analytics({ a: 90, b: null, c: null }))[0].candidate).toBeNull();
  });
});

describe('old evidence', () => {
  it('flags a skill only when its newest record is older than the limit', () => {
    const member = {
      account_id: 'a',
      skills: [
        { skill_name: 'Python', updated_at: '2025-01-01T00:00:00Z' },
        { skill_name: 'python', updated_at: '2026-12-01T00:00:00Z' },
        { skill_name: 'SQL', updated_at: '2026-01-01T00:00:00Z' },
        { skill_name: 'Go' },
      ],
    } as unknown as TeamMemberRecord;
    expect(staleEvidence([member], new Date('2026-12-22T00:00:00Z')).map((e) => e.skillName)).toEqual(['SQL']);
  });
});
