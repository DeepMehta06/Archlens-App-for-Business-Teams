/**
 * The UI-facing API. One map of handlers, used by the Forge resolver in production and by the
 * local dev server. Project key and account id come from the platform context, never the payload.
 */
import { RemoteError } from '../remote/clients';
import { schemas, type HandlerName } from './schemas';
import { WorkflowError, type Ctx, type Workflow } from './workflow';

export type HandlerResult = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string; retryable?: boolean } };

type Handler = (wf: Workflow, ctx: Ctx, payload: any) => Promise<unknown>;

const handlers: Record<HandlerName, Handler> = {
  overview: (wf, ctx) => wf.overview(ctx),
  connectProject: (wf, ctx, p) => wf.connectProject(ctx, p),
  addScopeDocument: (wf, ctx, p) => wf.addScopeDocument(ctx, p),
  transcribeFile: (wf, ctx, p) => wf.transcribeFile(ctx, p),
  scopeJob: (wf, ctx, p) => wf.scopeJob(ctx, p.jobId),
  ledger: (wf, ctx) => wf.ledger(ctx),
  ledgerItem: (wf, ctx, p) => wf.ledgerItem(ctx, p.itemId),
  setApproval: (wf, ctx, p) => wf.setApproval(ctx, p.itemId, p.approval),
  freezeBaseline: (wf, ctx, p) => wf.freezeBaseline(ctx, p),
  baselines: (wf, ctx) => wf.baselines(ctx),
  linkRequirement: (wf, ctx, p) => wf.linkRequirement(ctx, p),
  team: (wf, ctx) => wf.team(ctx),
  setTeam: (wf, ctx, p) => wf.setTeam(ctx, p.accountIds),
  rateSkills: (wf, ctx, p) => wf.rateSkills(ctx, p.accountId, p.skills),
  taxonomy: (wf, ctx) => wf.taxonomy(ctx),
  startAnalysis: (wf, ctx, p) => wf.startAnalysis(ctx, p),
  advanceAnalysis: (wf, ctx, p) => wf.advance(ctx, p.analysisId),
  getAnalysis: (wf, ctx, p) => wf.getAnalysis(ctx, p.analysisId),
  listAnalyses: (wf, ctx) => wf.listAnalyses(ctx),
  retryStage: (wf, ctx, p) => wf.retryStage(ctx, p.analysisId, p.stage),
  updateAssumptions: (wf, ctx, p) => wf.updateAssumptions(ctx, p.analysisId, p.assumptions),
  recordDecision: (wf, ctx, p) => wf.recordDecision(ctx, p),
  retryDecisionJira: (wf, ctx, p) => wf.retryDecisionJira(ctx, p.decisionId),
  recordClientConfirmation: (wf, ctx, p) => wf.recordClientConfirmation(ctx, p),
  scopeReceipt: (wf, ctx, p) => wf.scopeReceipt(ctx, p.decisionId),
  decisions: (wf, ctx) => wf.decisions(ctx),
  workItems: (wf, ctx) => wf.workItems(ctx),
  activity: (wf, ctx, p) => wf.activity(ctx, p.limit),
  teamAnalytics: (wf, ctx) => wf.teamAnalytics(ctx),
  scopeAlerts: (wf, ctx) => wf.scopeAlerts(ctx),
  dismissScopeAlert: (wf, ctx, p) => wf.dismissScopeAlert(ctx, p.issueKey),
  requestAssessment: (wf, ctx, p) => wf.requestAssessment(ctx, p),
  assessments: (wf, ctx) => wf.assessments(ctx),
  getAssessment: (wf, ctx, p) => wf.getAssessment(ctx, p.assessmentId),
  submitAssessment: (wf, ctx, p) => wf.submitAssessment(ctx, p.assessmentId, p.answers),
  startLearningPath: (wf, ctx, p) => wf.startLearningPath(ctx, p),
  learningPaths: (wf, ctx) => wf.learningPaths(ctx),
  getLearningPath: (wf, ctx, p) => wf.getLearningPath(ctx, p.pathId),
  setLearningProgress: (wf, ctx, p) => wf.setLearningProgress(ctx, p.pathId, p.completedNodes),
};

export const handlerNames = Object.keys(handlers) as HandlerName[];

export function toError(err: unknown): HandlerResult {
  if (err instanceof WorkflowError) return { ok: false, error: { code: err.code, message: err.message } };
  if (err instanceof RemoteError) return { ok: false, error: { code: `${err.remote}.${err.code}`, message: err.message, retryable: err.retryable } };
  const status = (err as { status?: number })?.status;
  if (status === 401 || status === 403) return { ok: false, error: { code: 'jira.forbidden', message: (err as Error).message } };
  return { ok: false, error: { code: 'internal', message: 'Something went wrong. Try again.' } };
}

export async function dispatch(wf: Workflow, name: string, ctx: Ctx | null, payload: unknown): Promise<HandlerResult> {
  if (!(name in handlers)) return { ok: false, error: { code: 'unknown_handler', message: `Unknown operation ${name}.` } };
  if (!ctx?.projectKey || !ctx.accountId) return { ok: false, error: { code: 'no_context', message: 'Open ArchLens from a Jira project.' } };
  const parsed = schemas[name as HandlerName].safeParse(payload ?? {});
  if (!parsed.success) {
    return { ok: false, error: { code: 'invalid_input', message: parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ') } };
  }
  try {
    return { ok: true, data: await handlers[name as HandlerName](wf, ctx, parsed.data) };
  } catch (err) {
    if (!(err instanceof WorkflowError) && !(err instanceof RemoteError)) console.error(`handler ${name} failed`, (err as Error)?.message);
    return toError(err);
  }
}
