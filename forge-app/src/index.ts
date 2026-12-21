/** Forge entry points: the Custom UI resolver and the Rovo action functions. */
import Resolver from '@forge/resolver';
import { ForgeJira } from './adapters/forge/jira';
import { ForgeStorage } from './adapters/forge/storage';
import { ForgeRemoteTransport } from './adapters/forge/transport';
import { actionSchemas, analyzeScopeChange, checkIssueScope, draftClientReply, getChangeAnalysis, getLearningPlans, getScopeAlerts, getScopeBaseline, getTeamAnalytics, getTeamCapability, suggestAssignee } from './app/actions';
import { buildWorkflow } from './app/container';
import { dispatch, handlerNames, toError } from './app/resolvers';
import type { Ctx, Workflow } from './app/workflow';

let workflow: Workflow | null = null;
const jira = new ForgeJira();

function wf(): Workflow {
  workflow ??= buildWorkflow({ jira, store: new ForgeStorage(), transport: new ForgeRemoteTransport() });
  return workflow;
}

const resolver = new Resolver();
for (const name of handlerNames) {
  resolver.define(name, async ({ payload, context }: { payload: unknown; context: any }) => {
    const projectKey = context?.extension?.project?.key;
    const ctx: Ctx | null = projectKey && context?.accountId ? { projectKey, accountId: context.accountId } : null;
    return dispatch(wf(), name, ctx, payload);
  });
}
export const handler = resolver.getDefinitions();

function accountIdFrom(context: any, payload: any): string | null {
  return context?.principal?.accountId ?? context?.accountId ?? payload?.context?.accountId ?? null;
}

async function runAction<T extends keyof typeof actionSchemas>(name: T, payload: any, context: any, run: (ctx: Ctx, input: any) => Promise<unknown>) {
  const parsed = actionSchemas[name].safeParse(payload ?? {});
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  const accountId = accountIdFrom(context, payload);
  if (!accountId) return { error: 'This action must be run by a signed-in user.' };
  const ctx: Ctx = { projectKey: parsed.data.projectKey, accountId };
  try {
    await jira.getProject(ctx.projectKey);
    return await run(ctx, parsed.data);
  } catch (err) {
    const result = toError(err);
    return { error: result.ok ? 'unknown' : result.error.message };
  }
}

export const rovoGetScopeBaseline = (payload: any, context: any) =>
  runAction('getScopeBaseline', payload, context, (ctx) => getScopeBaseline(wf(), ctx));

export const rovoAnalyzeScopeChange = (payload: any, context: any) =>
  runAction('analyzeScopeChange', payload, context, (ctx, input) => analyzeScopeChange(wf(), ctx, input));

export const rovoGetChangeAnalysis = (payload: any, context: any) =>
  runAction('getChangeAnalysis', payload, context, (ctx, input) => getChangeAnalysis(wf(), ctx, input.analysisId));

export const rovoGetTeamCapability = (payload: any, context: any) =>
  runAction('getTeamCapability', payload, context, (ctx, input) => getTeamCapability(wf(), ctx, input.analysisId));

export const rovoGetTeamAnalytics = (payload: any, context: any) =>
  runAction('getTeamAnalytics', payload, context, (ctx) => getTeamAnalytics(wf(), ctx));

export const rovoGetLearningPlans = (payload: any, context: any) =>
  runAction('getLearningPlans', payload, context, (ctx) => getLearningPlans(wf(), ctx));

export const rovoCheckIssueScope = (payload: any, context: any) =>
  runAction('checkIssueScope', payload, context, (ctx, input) => checkIssueScope(wf(), ctx, input.issueKey));

export const rovoDraftClientReply = (payload: any, context: any) =>
  runAction('draftClientReply', payload, context, (ctx, input) => draftClientReply(wf(), ctx, input));

export const rovoSuggestAssignee = (payload: any, context: any) =>
  runAction('suggestAssignee', payload, context, (ctx, input) => suggestAssignee(wf(), ctx, input));

export const rovoGetScopeAlerts = (payload: any, context: any) =>
  runAction('getScopeAlerts', payload, context, (ctx) => getScopeAlerts(wf(), ctx));

/**
 * Jira "issue created" event. There is no user, so Jira is read as the app. The check only runs for
 * projects connected to ArchLens that have a frozen baseline, and it only records an alert in ArchLens.
 */
let eventWorkflow: Workflow | null = null;
export async function onIssueCreated(event: any) {
  const issueKey: string | undefined = event?.issue?.key;
  const projectKey = issueKey?.split('-')[0];
  if (!issueKey || !projectKey) return;
  eventWorkflow ??= buildWorkflow({ jira: new ForgeJira('app'), store: new ForgeStorage(), transport: new ForgeRemoteTransport() });
  try {
    const result = await eventWorkflow.onIssueCreated(projectKey, issueKey);
    console.log(`scope drift check for ${issueKey}: ${result.action}${result.reason ? ` (${result.reason})` : ''}`);
  } catch (err) {
    console.warn(`scope drift check for ${issueKey} failed: ${(err as Error).message}`);
  }
}
