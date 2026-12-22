/** Wires the workflow to a concrete set of adapters. */
import type { Clock, JiraPort, RemoteTransport, StoragePort } from '../ports';
import { SkillsClient, ArchLensClient } from '../remote/clients';
import { Workflow } from './workflow';

export const systemClock: Clock = { now: () => new Date() };

export function buildWorkflow(input: { jira: JiraPort; store: StoragePort; transport: RemoteTransport; clock?: Clock; budgetMs?: number; eventBudgetMs?: number; pollMs?: number }): Workflow {
  return new Workflow({
    jira: input.jira,
    store: input.store,
    archlens: new ArchLensClient(input.transport),
    skills: new SkillsClient(input.transport),
    clock: input.clock ?? systemClock,
    budgetMs: input.budgetMs,
    eventBudgetMs: input.eventBudgetMs,
    pollMs: input.pollMs,
  });
}
