/**
 * Typed clients for the two Python backends' /forge/v1 APIs. Responses are validated with zod
 * so a backend contract change fails loudly instead of rendering wrong data.
 */
import { z } from 'zod';
import type { CapabilityResult, ChangeReport } from '../domain/types';
import type { RemoteRequest, RemoteResponse, RemoteTransport } from '../ports';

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
  created_at: z.string().optional(),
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
  skills_user_id: z.string().nullable(),
  skills: z.array(
    z.object({ skill_id: z.string(), skill_name: z.string(), competency: z.number(), source: z.string(), level: z.string(), updated_at: z.string().optional() }),
  ),
});
export type TeamMemberRecord = z.infer<typeof teamMember>;


const assessmentSkill = z.object({ skill_name: z.string(), category: z.string().optional(), required_level: z.number().optional() });
const assessmentResultSkill = z.object({
  skill_name: z.string(),
  skill_key: z.string(),
  competency: z.number(),
  level: z.string(),
  questions: z.number(),
  correct: z.number(),
  missed_concepts: z.array(z.string()),
  confidence: z.enum(['normal', 'low']),
  required_level: z.number().nullable().optional(),
});
const assessment = z.object({
  id: z.string(),
  account_id: z.string(),
  requested_by: z.string(),
  title: z.string(),
  context: z.string(),
  skills: z.array(assessmentSkill),
  status: z.enum(['generating', 'ready', 'submitted', 'failed']),
  error_message: z.string().nullable(),
  question_count: z.number(),
  created_at: z.string(),
  submitted_at: z.string().nullable(),
  result: z
    .object({
      skills: z.array(assessmentResultSkill),
      review: z.array(
        z.object({
          question_id: z.string(),
          skill_name: z.string(),
          question: z.string(),
          options: z.array(z.string()),
          chosen_index: z.number(),
          correct_index: z.number(),
          correct: z.boolean(),
          explanation: z.string(),
        }),
      ),
    })
    .nullable(),
  questions: z
    .array(z.object({ id: z.string(), skill_key: z.string(), skill_name: z.string(), type: z.string(), difficulty: z.string(), question: z.string(), options: z.array(z.string()) }))
    .optional(),
});
export type Assessment = z.infer<typeof assessment>;

const learningNode = z
  .object({
    node_number: z.number(),
    node_type: z.string(),
    scope: z.string().optional(),
    description: z.string().optional(),
    gap_reduction_percentage: z.number().optional(),
    estimated_duration_minutes: z.number().optional(),
    learning_objectives: z.array(z.string()).optional(),
    key_concepts: z.array(z.string()).optional(),
    difficulty_level: z.string().optional(),
  })
  .passthrough();
const learningPath = z.object({
  id: z.string(),
  account_id: z.string(),
  skill_name: z.string(),
  status: z.string(),
  stage: z.string(),
  error_message: z.string().nullable(),
  source: z.string().nullable().optional(),
  current_competency: z.number(),
  target_competency: z.number(),
  context: z.string(),
  path: z
    .object({
      analysis: z.record(z.string(), z.unknown()).optional(),
      design: z.record(z.string(), z.unknown()).optional(),
      learning_objectives: z.array(z.string()).optional(),
      success_criteria: z.array(z.string()).optional(),
      prerequisites: z.array(z.string()).optional(),
      nodes: z.array(learningNode),
    })
    .passthrough()
    .nullable(),
  completed_nodes: z.array(z.number()),
  progress_percent: z.number().nullable(),
  projected_competency: z.number().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type LearningPathView = z.infer<typeof learningPath>;

const teamAnalytics = z.object({
  members: z.array(
    z.object({
      account_id: z.string(),
      display_name: z.string(),
      evidence_points: z.number(),
      average_competency: z.number().nullable(),
      strongest: z.tuple([z.string(), z.number()]).nullable(),
    }),
  ),
  heatmap: z.array(
    z.object({
      skill_key: z.string(),
      name: z.string(),
      category: z.string(),
      cells: z.record(z.string(), z.number().nullable()),
      best: z.number(),
      average: z.number(),
      assessed_by: z.number(),
      proficient_members: z.array(z.string()),
    }),
  ),
  distribution: z.array(z.object({ level: z.string(), count: z.number() })),
  critical_gaps: z.array(z.object({ kind: z.enum(['team_gap', 'single_point_of_failure']), skill: z.string(), category: z.string(), best: z.number(), detail: z.string() })),
  categories: z.array(z.object({ category: z.string(), skills: z.number(), average_best: z.number(), below_threshold: z.number() })),
  without_evidence: z.array(z.string()),
  unknown_members: z.array(z.string()),
  gap_threshold: z.number(),
  evidence_points: z.number(),
});
export type TeamAnalytics = z.infer<typeof teamAnalytics>;

async function call<T>(transport: RemoteTransport, remote: 'archlens' | 'skills', req: RemoteRequest, schema: z.ZodType<T>): Promise<T> {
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
    const fallback = response.status >= 500
      ? `The ${remote} service is unavailable right now (HTTP ${response.status}). Try again shortly.`
      : `${remote} returned HTTP ${response.status}`;
    const message = typeof detail?.message === 'string' ? detail.message : fallback;
    throw new RemoteError(remote, response.status, code, message);
  }
  const parsed = schema.safeParse(response.body);
  if (!parsed.success) {
    throw new RemoteError(remote, 502, 'contract_mismatch', `${remote} returned an unexpected response for ${req.path}`);
  }
  return parsed.data;
}

const p = (key: string) => `/forge/v1/projects/${encodeURIComponent(key)}`;

/**
 * If ArchLens answers "project_not_linked" (its database was reset or replaced while Jira still
 * remembers the link), re-link the project once and repeat the request instead of failing.
 */
export class RelinkingTransport implements RemoteTransport {
  relink?: (projectKey: string) => Promise<void>;
  private pending = new Map<string, Promise<void>>();

  constructor(private readonly inner: RemoteTransport) {}

  async request(remote: 'archlens' | 'skills', req: RemoteRequest): Promise<RemoteResponse> {
    const response = await this.inner.request(remote, req);
    const key = /^\/forge\/v1\/projects\/([^/]+)/.exec(req.path)?.[1];
    const detail = ((response.body ?? {}) as Record<string, any>).detail as Record<string, any> | undefined;
    if (remote !== 'archlens' || response.status !== 404 || detail?.error_code !== 'project_not_linked' || !key || !this.relink || req.method === 'PUT') {
      return response;
    }
    const projectKey = decodeURIComponent(key);
    let running = this.pending.get(projectKey);
    if (!running) {
      running = this.relink(projectKey).finally(() => this.pending.delete(projectKey));
      this.pending.set(projectKey, running);
    }
    await running;
    return this.inner.request(remote, req);
  }
}

export class ArchLensClient {
  private readonly relinking: RelinkingTransport;
  private readonly transport: RemoteTransport;

  constructor(transport: RemoteTransport) {
    this.relinking = new RelinkingTransport(transport);
    this.transport = this.relinking;
  }

  /** Called by the workflow, which knows how to rebuild the link from Jira. */
  set relink(fn: (projectKey: string) => Promise<void>) {
    this.relinking.relink = fn;
  }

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

  createCompareJob(key: string, body: { snapshot_id: string; incoming_text: string; file_candidates?: boolean }, idempotencyKey: string) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/compare-jobs`, body, idempotencyKey },
      z.object({ job, replayed: z.boolean() }));
  }

  transcribeFile(key: string, body: { data_base64: string; format: string }) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/transcripts`, body },
      z.object({ text: z.string(), model: z.string() }));
  }

  draftClientReply(key: string, reportId: string, body: { language: 'english' | 'hinglish'; stance?: string }) {
    return call(this.transport, 'archlens', { method: 'POST', path: `${p(key)}/change-reports/${encodeURIComponent(reportId)}/client-reply`, body },
      z.object({ draft: z.string(), language: z.string(), model: z.string(), note: z.string() }));
  }

  async getChangeReport(key: string, reportId: string): Promise<ChangeReport> {
    return call(this.transport, 'archlens', { method: 'GET', path: `${p(key)}/change-reports/${encodeURIComponent(reportId)}` },
      z.object({ id: z.string(), findings: z.array(z.record(z.string(), z.unknown())) }).passthrough()) as unknown as Promise<ChangeReport>;
  }
}

export class SkillsClient {
  constructor(private readonly transport: RemoteTransport) {}

  createCapabilityJob(body: {
    project: { key: string; name: string };
    requirements: Array<{ id: string; title?: string; text: string }>;
    team_account_ids: string[];
  }, idempotencyKey: string) {
    return call(this.transport, 'skills', { method: 'POST', path: '/forge/v1/capability-jobs', body, idempotencyKey },
      z.object({ job: capabilityJob, replayed: z.boolean() })) as Promise<{ job: CapabilityJob; replayed: boolean }>;
  }

  getCapabilityJob(jobId: string) {
    return call(this.transport, 'skills', { method: 'GET', path: `/forge/v1/capability-jobs/${encodeURIComponent(jobId)}` }, capabilityJob) as Promise<CapabilityJob>;
  }

  listTeamMembers() {
    return call(this.transport, 'skills', { method: 'GET', path: '/forge/v1/team-members' }, z.array(teamMember));
  }

  putTeamMember(accountId: string, body: { display_name: string; skills_user_id?: string | null }) {
    return call(this.transport, 'skills', { method: 'PUT', path: `/forge/v1/team-members/${encodeURIComponent(accountId)}`, body },
      z.object({ account_id: z.string(), display_name: z.string(), created: z.boolean() }));
  }

  putMemberSkills(accountId: string, skills: Array<{ skill_name: string; competency: number; skill_id?: string }>) {
    return call(this.transport, 'skills', { method: 'PUT', path: `/forge/v1/team-members/${encodeURIComponent(accountId)}/skills`, body: { skills } },
      z.object({ account_id: z.string(), updated: z.number() }));
  }

  taxonomy() {
    return call(this.transport, 'skills', { method: 'GET', path: '/forge/v1/taxonomy' },
      z.array(z.object({ skill_id: z.string(), name: z.string(), category: z.string(), subcategory: z.string().nullable().optional() })));
  }

  teamAnalytics(accountIds: string[]) {
    return call(this.transport, 'skills', { method: 'GET', path: `/forge/v1/team-analytics?account_ids=${encodeURIComponent(accountIds.join(','))}` }, teamAnalytics);
  }

  createAssessment(body: { account_id: string; title?: string; context?: string; skills: Array<{ skill_name: string; category?: string; required_level?: number }> }, idempotencyKey: string) {
    return call(this.transport, 'skills', { method: 'POST', path: '/forge/v1/assessments', body, idempotencyKey }, z.object({ assessment, replayed: z.boolean() }));
  }

  listAssessments() {
    return call(this.transport, 'skills', { method: 'GET', path: '/forge/v1/assessments' }, z.array(assessment));
  }

  getAssessment(id: string) {
    return call(this.transport, 'skills', { method: 'GET', path: `/forge/v1/assessments/${encodeURIComponent(id)}` }, assessment);
  }

  submitAssessment(id: string, answers: Record<string, number>) {
    return call(this.transport, 'skills', { method: 'POST', path: `/forge/v1/assessments/${encodeURIComponent(id)}/submit`, body: { answers } }, z.object({ assessment, replayed: z.boolean() }));
  }

  createLearningPath(
    body: { account_id: string; skill_name: string; category?: string; current_competency: number; target_competency: number; priority?: string; context?: string; root_problem?: string },
    idempotencyKey: string,
  ) {
    return call(this.transport, 'skills', { method: 'POST', path: '/forge/v1/learning-paths', body, idempotencyKey }, z.object({ path: learningPath, replayed: z.boolean() }));
  }

  listLearningPaths() {
    return call(this.transport, 'skills', { method: 'GET', path: '/forge/v1/learning-paths' }, z.array(learningPath));
  }

  getLearningPath(id: string) {
    return call(this.transport, 'skills', { method: 'GET', path: `/forge/v1/learning-paths/${encodeURIComponent(id)}` }, learningPath);
  }

  setLearningProgress(id: string, completedNodes: number[]) {
    return call(this.transport, 'skills', { method: 'PUT', path: `/forge/v1/learning-paths/${encodeURIComponent(id)}/progress`, body: { completed_nodes: completedNodes } }, learningPath);
  }
}
