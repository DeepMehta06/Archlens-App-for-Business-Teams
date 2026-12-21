/**
 * Typed clients for the two Python backends' /forge/v1 APIs. Responses are validated with zod
 * so a backend contract change fails loudly instead of rendering wrong data.
 */
import { z } from 'zod';
import type { CapabilityResult, ChangeReport } from '../domain/types';
import type { RemoteRequest, RemoteTransport } from '../ports';

export class RemoteError extends Error {
  constructor(
    readonly remote: string,
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }

  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

const job = z.object({
  id: z.string(),
  status: z.enum(['queued', 'processing', 'completed', 'failed']),
  stage: z.string(),
  progress: z.number().optional(),
  error_message: z.string().nullable().optional(),
  result_json: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type ArchLensJob = z.infer<typeof job>;

const evidence = z.object({
  id: z.string(),
  quote: z.string().nullable(),
  highlight: z.string().nullable().optional(),
  speaker: z.string().nullable(),
  speaker_role: z.string(),
  verification_status: z.string(),
  verification_note: z.string().nullable().optional(),
  unit_numbers: z.array(z.number()).nullable().optional(),
  source_label: z.string().nullable().optional(),
});

const ledgerItem = z.object({
  id: z.string(),
  display_id: z.string(),
  item_type: z.string(),
  title: z.string(),
  description: z.string(),
  evidence_status: z.string(),
  approval_status: z.enum(['needs_review', 'approved', 'rejected']),
  risk_level: z.string(),
  stated_by: z.string(),
  evidence_total: z.number(),
  evidence_verified: z.number(),
  open_questions: z.number(),
});
export type LedgerItem = z.infer<typeof ledgerItem>;
const ledgerDetail = ledgerItem.extend({ evidence: z.array(evidence) });
export type LedgerItemDetail = z.infer<typeof ledgerDetail>;

const question = z.object({
  id: z.string(),
  ledger_item_id: z.string().nullable(),
  question: z.string(),
  reason: z.string(),
  priority: z.string(),
  status: z.string(),
});
export type Question = z.infer<typeof question>;

const snapshot = z.object({
  id: z.string(),
  version: z.number(),
  label: z.string(),
  snapshot_json: z.object({ items: z.array(z.record(z.string(), z.unknown())) }).passthrough(),
  created_at: z.string(),
});
export type Snapshot = z.infer<typeof snapshot>;

const capabilityJob = z.object({
  id: z.string(),
  status: z.enum(['queued', 'processing', 'completed', 'failed']),
  stage: z.string(),
  result: z.unknown().nullable(),
  error_message: z.string().nullable(),
});
export type CapabilityJob = z.infer<typeof capabilityJob> & { result: CapabilityResult | null };

const teamMember = z.object({
  account_id: z.string(),
  display_name: z.string(),
  adivirtus_user_id: z.string().nullable(),
  skills: z.array(
    z.object({ skill_id: z.string(), skill_name: z.string(), competency: z.number(), source: z.string(), level: z.string() }),
  ),
});
export type TeamMemberRecord = z.infer<typeof teamMember>;

async function call<T>(transport: RemoteTransport, remote: 'archlens' | 'adivirtus', req: RemoteRequest, schema: z.ZodType<T>): Promise<T> {
  let response;
  try {
    response = await transport.request(remote, req);
  } catch (err) {
    throw new RemoteError(remote, 0, 'unreachable', `${remote} could not be reached: ${(err as Error).message}`);
  }
  if (response.status >= 400) {
    const body = (response.body ?? {}) as Record<string, any>;
    const detail = body.detail ?? body;
    const code = typeof detail?.error_code === 'string' ? detail.error_code : `http_${response.status}`;
    const message = typeof detail?.message === 'string' ? detail.message : `${remote} returned HTTP ${response.status}`;
    throw new RemoteError(remote, response.status, code, message);
  }
  const parsed = schema.safeParse(response.body);
  if (!parsed.success) {
    throw new RemoteError(remote, 502, 'contract_mismatch', `${remote} returned an unexpected response for ${req.path}`);
  }
  return parsed.data;
}

const p = (key: string) => `/forge/v1/projects/${encodeURIComponent(key)}`;

export class ArchLensClient {
  constructor(private readonly transport: RemoteTransport) {}

  linkProject(key: string, body: { name: string; description?: string | null; my_name?: string | null }) {
    return call(this.transport, 'archlens', { method: 'PUT', path: p(key), body },
      z.object({ project_id: z.string(), jira_project_key: z.string(), name: z.string(), created: z.boolean() }));
  }

  addSource(key: string, body: { text: string; label?: string; me?: string }, idempotencyKey: string) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/sources`, body, idempotencyKey },
      z.object({ source: z.object({ id: z.string(), label: z.string() }).passthrough(), job, replayed: z.boolean() }));
  }

  getJob(key: string, jobId: string) {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/jobs/${encodeURIComponent(jobId)}` }, job);
  }

  getLedger(key: string) {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/ledger` }, z.array(ledgerItem));
  }

  getItem(key: string, itemId: string) {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/items/${encodeURIComponent(itemId)}` }, ledgerDetail);
  }

  setApproval(key: string, itemId: string, approval: 'approved' | 'rejected' | 'needs_review') {
    return call(this.transport, 'archlens', { method: 'PATCH', path: `${p(key)}/items/${encodeURIComponent(itemId)}`, body: { approval_status: approval } }, ledgerItem);
  }

  getQuestions(key: string) {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/questions` }, z.array(question));
  }

  createSnapshot(key: string, label: string | undefined, idempotencyKey: string) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/snapshots`, body: { label }, idempotencyKey }, snapshot);
  }

  listSnapshots(key: string) {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/snapshots` }, z.array(snapshot));
  }

  createCompareJob(key: string, body: { snapshot_id: string; incoming_text: string }, idempotencyKey: string) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/compare-jobs`, body, idempotencyKey },
      z.object({ job, replayed: z.boolean() }));
  }

  async getChangeReport(key: string, reportId: string): Promise<ChangeReport> {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/change-reports/${encodeURIComponent(reportId)}` },
      z.object({ id: z.string(), findings: z.array(z.record(z.string(), z.unknown())) }).passthrough()) as unknown as Promise<ChangeReport>;
  }
}

export class AdiVirtusClient {
  constructor(private readonly transport: RemoteTransport) {}

  createCapabilityJob(body: {
    project: { key: string; name: string };
    requirements: Array<{ id: string; title?: string; text: string }>;
    team_account_ids: string[];
  }, idempotencyKey: string) {
    return call(this.transport, 'adivirtus', { method: 'POST', path: '/forge/v1/capability-jobs', body, idempotencyKey },
      z.object({ job: capabilityJob, replayed: z.boolean() })) as Promise<{ job: CapabilityJob; replayed: boolean }>;
  }

  getCapabilityJob(jobId: string) {
    return call(this.transport, 'adivirtus', { method: 'GET', path: `/forge/v1/capability-jobs/${encodeURIComponent(jobId)}` }, capabilityJob) as Promise<CapabilityJob>;
  }

  listTeamMembers() {
    return call(this.transport, 'adivirtus', { method: 'GET', path: '/forge/v1/team-members' }, z.array(teamMember));
  }

  putTeamMember(accountId: string, body: { display_name: string; adivirtus_user_id?: string | null }) {
    return call(this.transport, 'adivirtus', { method: 'PUT', path: `/forge/v1/team-members/${encodeURIComponent(accountId)}`, body },
      z.object({ account_id: z.string(), display_name: z.string(), created: z.boolean() }));
  }

  putMemberSkills(accountId: string, skills: Array<{ skill_name: string; competency: number; skill_id?: string }>) {
    return call(this.transport, 'adivirtus', { method: 'PUT', path: `/forge/v1/team-members/${encodeURIComponent(accountId)}/skills`, body: { skills } },
      z.object({ account_id: z.string(), updated: z.number() }));
  }

  taxonomy() {
    return call(this.transport, 'adivirtus', { method: 'GET', path: '/forge/v1/taxonomy' },
      z.array(z.object({ skill_id: z.string(), name: z.string(), category: z.string(), subcategory: z.string().nullable().optional() })));
  }
}
