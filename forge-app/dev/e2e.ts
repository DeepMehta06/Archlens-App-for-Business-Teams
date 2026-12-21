/**
 * Local end-to-end run against the real Docker backends (ArchLens with the fixture model,
 * AdiVirtus with local Supabase/OpenAI stand-ins), mock Jira and file storage. Every call goes
 * through the same resolver dispatch the Forge UI uses. Exits non-zero on the first failure.
 *
 *   docker compose up -d --build   (from the project root)
 *   npm run e2e
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dispatch } from '../src/app/resolvers';
import type { Ctx } from '../src/app/workflow';
import { accountContext, LOCAL_DIR, localWorkflow, PROJECT_KEY } from './local';

const runDir = join(LOCAL_DIR, `e2e-${Date.now()}`);
mkdirSync(runDir, { recursive: true });
const runTag = Date.now().toString(36);
const { workflow, jira } = localWorkflow(runDir, `ari:cloud:ecosystem::installation/e2e-${runTag}`);
const pm: Ctx = { projectKey: PROJECT_KEY, accountId: 'mock-asha' };
const steps: Array<{ step: string; detail: string }> = [];

const asha: Ctx = { projectKey: PROJECT_KEY, accountId: 'mock-asha' };
const ben: Ctx = { projectKey: PROJECT_KEY, accountId: 'mock-ben' };
const chen: Ctx = { projectKey: PROJECT_KEY, accountId: 'mock-chen' };

async function attempt(name: string, payload: unknown, as: Ctx = pm) {
  return accountContext.run(as.accountId, () => dispatch(workflow, name, as, payload));
}

async function call<T = any>(name: string, payload: unknown = {}, as: Ctx = pm): Promise<T> {
  const result = await attempt(name, payload, as);
  if (!result.ok) throw new Error(`${name} failed: ${result.error.code} ${result.error.message}`);
  return result.data as T;
}

function ok(step: string, detail: string) {
  steps.push({ step, detail });
  console.log(`PASS  ${step.padEnd(34)} ${detail}`);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function poll<T>(fn: () => Promise<T>, done: (v: T) => boolean, label: string, tries = 40): Promise<T> {
  for (let i = 0; i < tries; i += 1) {
    const value = await fn();
    if (done(value)) return value;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function main() {
  const project = await jira.getProject(PROJECT_KEY);
  ok('1 sample Jira project', `${project.key} "${project.name}" with ${(await jira.searchIssues(PROJECT_KEY)).length} issues (MOCK Jira)`);

  await call('connectProject', { myName: 'Riya' });
  const chat = readFileSync(resolve(__dirname, '..', '..', 'services', 'archlens', 'backend', 'app', 'demo', 'pune_clinic_chat.txt'), 'utf8');
  const doc = await call('addScopeDocument', { text: chat, label: 'Client WhatsApp kickoff', me: 'Riya', requestId: `e2e-doc-${runTag}` });
  ok('2 upload initial requirements', `source ${doc.sourceId}, job ${doc.job.id}`);

  const job = await poll(() => call('scopeJob', { jobId: doc.job.id }), (j: any) => j.status === 'completed' || j.status === 'failed', 'extraction');
  assert(job.status === 'completed', `extraction ${job.status}: ${job.error_message}`);
  const { items } = await call('ledger');
  assert(items.length > 0, 'no ledger items extracted');
  assert(items.every((i: any) => i.evidence_verified === i.evidence_total && i.evidence_total > 0), 'unverified evidence');
  ok('3 extract + verify (ArchLens)', `${items.length} items, all evidence verified, ${items.filter((i: any) => i.evidence_status === 'tentative').length} tentative (hedged)`);

  for (const item of items) await call('setApproval', { itemId: item.id, approval: 'approved' });
  const snapshot = await call('freezeBaseline', { label: 'Signed-off scope', requestId: `e2e-freeze-${runTag}` });
  ok('4 approve + freeze baseline', `baseline v${snapshot.version} (${snapshot.id}) with ${snapshot.snapshot_json.items.length} items`);

  const timeline = items.find((i: any) => /8 weeks/.test(i.description));
  if (timeline) await call('linkRequirement', { requirementId: timeline.id, issueKey: 'PAY-6' });

  const team = await call('setTeam', { accountIds: ['mock-asha', 'mock-ben', 'mock-chen'] });
  await call('rateSkills', { accountId: 'mock-asha', skills: [{ skillName: 'Payment Systems', competency: 85 }, { skillName: 'API Development', competency: 65 }] });
  await call('rateSkills', { accountId: 'mock-ben', skills: [{ skillName: 'Software Testing', competency: 70 }] });

  const incoming = 'Add a payment gateway with credit cards and refunds.\nTimeline ab 12 weeks kar do, 8 weeks mein nahi hoga.\nReminders WhatsApp pe hi bhejna hai.\nAdd a loyalty rewards program with discount coupons for repeat visitors.';
  const started = await call('startAnalysis', { incomingText: incoming, label: 'Client follow-up', requestId: `e2e-analysis-${runTag}` });
  ok('5 introduce changed requirements', `analysis ${started.analysis.id} against baseline v${started.analysis.snapshotVersion}`);

  const view = await poll(() => call('advanceAnalysis', { analysisId: started.analysis.id }), (v: any) => v.analysis.status !== 'running', 'analysis');
  assert(view.analysis.status === 'ready', `analysis ${view.analysis.status}: ${JSON.stringify(view.analysis.stages)}`);
  const types = view.report.findings.map((f: any) => f.scope_change_type);
  assert(types.includes('addition') && types.includes('modification'), `unexpected findings ${types}`);
  const mod = view.report.findings.find((f: any) => f.scope_change_type === 'modification');
  assert(mod.incoming_evidence.verified && mod.original_requirements.length, 'modification lacks evidence');
  ok('6 change report (ArchLens)', `${types.join(', ')}; "${mod.incoming_evidence.quote}" vs ${mod.original_requirements[0].display_id} "${mod.original_requirements[0].evidence[0]?.quote}"`);

  const skills = view.capability.coverage.skills;
  assert(skills.length > 0, 'no required skills');
  ok('7 required skills (AdiVirtus)', skills.map((s: any) => `${s.name}≥${s.required_level}`).join(', '));
  ok('8 team skill gaps', skills.map((s: any) => `${s.name}: ${s.status}`).join('; '));

  const affected = view.outputs.impact.changes.flatMap((c: any) => c.affectedIssues.map((i: any) => `${i.key}(${i.reason.kind})`));
  ok('9 affected Jira issues', affected.join(', ') || 'none');
  ok('10 impact analysis', `${view.outputs.impact.risks.length} risks; weeks: ${view.outputs.impact.delivery.weeks.kind}`);
  ok('11 scenarios A-D', view.outputs.scenarios.map((s: any) => `${s.id}: ${s.skills.uncovered.value} uncovered, ${s.risks.length} risks`).join(' | '));

  const changeIds = view.outputs.impact.changes.map((c: any) => c.findingId);
  const effortDays = Object.fromEntries(changeIds.map((id: string, i: number) => [id, i === 0 ? 15 : 3]));
  const tuned = await call('updateAssumptions', {
    analysisId: started.analysis.id,
    assumptions: { effortDays, capacityDaysPerWeek: 6, addedCapacityDaysPerWeek: 4, specialistSkills: skills.filter((s: any) => s.status !== 'covered').map((s: any) => s.name), targetWeeks: 3 },
  });
  ok('12 change what-if assumptions', `weeks now ${tuned.outputs.impact.delivery.weeks.value} (${tuned.outputs.impact.delivery.weeks.kind}); A=${tuned.outputs.scenarios[0].timeline.weeks.value}w`);
  ok('13 review recomputed impact', `suggestion Plan ${tuned.outputs.recommendation.scenarioId}: ${tuned.outputs.recommendation.reasons[0]}`);

  const items2 = await call('workItems');
  const taskType = items2.issueTypes.find((t: any) => t.name === 'Task');
  const decisionInput = {
    analysisId: started.analysis.id,
    scenarioId: tuned.outputs.recommendation.scenarioId,
    outcome: 'approved',
    notes: 'Approved by PM in local E2E run.',
    requestId: `e2e-decision-${runTag}`,
    changeRequest: { issueTypeId: taskType.id, summary: 'Scope change: payment gateway and 12-week timeline', linkIssueKeys: [...new Set<string>(view.outputs.impact.changes.flatMap((c: any) => c.affectedIssues.map((i: any) => i.key)))] },
  };
  const decision = await call('recordDecision', decisionInput);
  assert(decision.jira.status === 'created', `jira ${decision.jira.status}: ${decision.jira.error}`);
  const again = await call('recordDecision', decisionInput);
  const crs = (await jira.searchIssues(PROJECT_KEY)).filter((i) => i.labels.includes(`archlens-cr-${decision.id}`));
  assert(again.id === decision.id && crs.length === 1, 'duplicate change request');
  ok('14 record decision + Jira CR', `${decision.id} -> ${decision.jira.issueKey} linked [${decision.jira.linked.join(', ')}]; replay created no duplicate`);

  const log = await call('activity', { limit: 100 });
  const property = jira.property(decision.jira.issueKey, 'archlens-decision') as any;
  assert(property?.analysisId === started.analysis.id && property?.reportId === view.analysis.reportId, 'issue property ids mismatch');
  assert(log.some((a: any) => a.type === 'jira.change_request_created' && a.refs.issueKey === decision.jira.issueKey), 'activity missing CR');
  ok('15 activity log + IDs', `${log.length} events; ${decision.jira.issueKey} -> analysis ${property.analysisId}, report ${property.reportId}, plan ${property.scenarioId}; team ${team.length}`);

  const assessment = await call('requestAssessment', {
    accountId: 'mock-asha',
    skills: [{ skillName: 'Payment Systems', requiredLevel: 80 }],
    context: 'Payment gateway change',
    requestId: `e2e-assess-${runTag}`,
  }, chen);
  const readyAssessment = await poll(() => call('getAssessment', { assessmentId: assessment.id }, chen), (a: any) => a.status !== 'generating', 'question generation');
  assert(readyAssessment.status === 'ready', `assessment ${readyAssessment.status}: ${readyAssessment.error_message}`);
  const asAsha = await call('getAssessment', { assessmentId: assessment.id }, asha);
  assert(asAsha.questions.length === 5 && asAsha.questions.every((q: any) => q.correct_index === undefined && q.explanation === undefined), 'learner view leaks the answer key');
  assert(!(await call('getAssessment', { assessmentId: assessment.id }, chen)).questions, 'questions visible to someone else');
  const answers = Object.fromEntries(asAsha.questions.map((q: any) => [q.id, 0]));
  const forbidden = await attempt('submitAssessment', { assessmentId: assessment.id, answers }, chen);
  assert(!forbidden.ok && forbidden.error.code.endsWith('not_your_record'), `requester could submit for someone else: ${JSON.stringify(forbidden)}`);
  const taken = await call('submitAssessment', { assessmentId: assessment.id, answers }, asha);
  const scored = taken.result.skills[0];
  ok('16 assessment (generate, take, score)', `${scored.skill_name}: ${scored.competency}/100 (${scored.correct}/${scored.questions} correct), answer key hidden, requester cannot submit for Asha`);

  const second = await call('startAnalysis', { incomingText: 'Add a payment gateway with credit cards and refunds.', label: 'Gateway follow-up', requestId: `e2e-analysis2-${runTag}` });
  const secondView = await poll(() => call('advanceAnalysis', { analysisId: second.analysis.id }), (v: any) => v.analysis.status !== 'running', 'second analysis');
  const payment = secondView.capability?.coverage.skills.find((s: any) => s.name === 'Payment Systems');
  assert(payment?.evidence_sources.includes('quiz_assessment'), `assessment not reflected: ${JSON.stringify(payment?.evidence_sources)}`);
  ok('17 gap dashboard uses the result', `Payment Systems best ${payment.best_competency} from ${payment.evidence_sources.join(' + ')}, priority ${payment.priority}; ${secondView.capability.coverage.categories.length} categories`);

  const analytics = await call('teamAnalytics');
  assert(analytics.heatmap.some((r: any) => r.name === 'Payment Systems') && analytics.distribution.length === 5, 'analytics missing data');
  ok('18 team analytics', `${analytics.evidence_points} data points; critical gaps: ${analytics.critical_gaps.map((c: any) => `${c.skill} (${c.kind})`).join(', ') || 'none'}`);

  const path = await call('startLearningPath', { accountId: 'mock-ben', skillName: 'Financial Regulations', category: 'domain_knowledge', currentCompetency: 20, targetCompetency: 75, context: 'Payment change', requestId: `e2e-path-${runTag}` });
  const ready = await poll(() => call('getLearningPath', { pathId: path.id }), (p: any) => p.status !== 'queued' && p.status !== 'processing', 'learning path');
  assert(ready.status === 'completed' && ready.path.nodes.length >= 3, `path ${ready.status}: ${ready.error_message}`);
  const blocked = await attempt('setLearningProgress', { pathId: path.id, completedNodes: [1] }, asha);
  assert(!blocked.ok, "another team member could tick off Ben's steps");
  const progressed = await call('setLearningProgress', { pathId: path.id, completedNodes: [1, 2] }, ben);
  assert(progressed.progress_percent > 0 && progressed.projected_competency > 20, 'progress not reflected');
  ok('19 learning path', `${ready.path.nodes.length} steps (${ready.source}); Ben at ${progressed.progress_percent}% -> projected ${progressed.projected_competency}; only Ben can tick steps`);

  const financial = secondView.capability.coverage.skills.find((s: any) => /Financial/.test(s.name));
  if (financial) {
    const applied = await call('updateAssumptions', { analysisId: second.analysis.id, assumptions: { skillOverrides: { [financial.skill_key]: 75 } } });
    const outcome = applied.outputs.scenarios[0].skills.outcomes.find((o: any) => o.skillKey === financial.skill_key);
    ok('20 learning path feeds What-If', `${financial.name} assumed 75 -> Plan A outcome ${outcome.outcome}`);
  }

  console.log(`\nAll ${steps.length} steps passed. Data: ${runDir}`);
}

main().catch((err) => {
  console.error(`FAIL  ${err.message}`);
  process.exit(1);
});
