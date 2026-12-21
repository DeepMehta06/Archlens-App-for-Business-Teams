/**
 * TEST DOUBLE for the two Python backends. Implements the same /forge/v1 contracts as
 * services/archlens/backend/app/forge/routes.py and services/adivirtus/backend/forge_adapter/views.py
 * in memory, including idempotency replay and asynchronous jobs that finish on a later poll.
 */
import type { RemoteRequest, RemoteResponse, RemoteTransport } from '../src/ports';
import { capability, report } from './fixtures';

type Job = { id: string; status: string; stage: string; progress: number; error_message: string | null; result_json: Record<string, unknown> | null; polls: number };

export class FakeRemotes implements RemoteTransport {
  calls: Array<{ remote: string; method: string; path: string; idempotencyKey?: string; body?: any }> = [];
  analytics: any = null;
  failNext: Partial<Record<'compare' | 'capability' | 'createCompareHttp', string>> = {};
  private idem = new Map<string, string>();
  private jobs = new Map<string, Job>();
  private capJobs = new Map<string, Job>();
  private items = [
    { id: 'itm_timeline', display_id: 'CON-001', item_type: 'constraint', title: 'Timeline 8 weeks', description: 'Delivery within 8 weeks.', evidence_status: 'explicit', approval_status: 'needs_review', risk_level: 'medium', stated_by: 'client', evidence_total: 1, evidence_verified: 1, open_questions: 0 },
    { id: 'itm_upi', display_id: 'REQ-001', item_type: 'requirement', title: 'UPI advance payment', description: 'Patients pay by UPI in advance.', evidence_status: 'explicit', approval_status: 'needs_review', risk_level: 'high', stated_by: 'client', evidence_total: 1, evidence_verified: 1, open_questions: 0 },
  ];
  private snapshots: any[] = [];
  private members: any[] = [];
  private n = 0;
  private assessments = new Map<string, any>();
  private paths = new Map<string, any>();

  private ok(body: unknown, status = 200): RemoteResponse {
    return { status, body };
  }

  private replay(req: RemoteRequest, op: string): string | undefined {
    if (!req.idempotencyKey) return undefined;
    return this.idem.get(`${op}:${req.idempotencyKey}`);
  }

  private job(map: Map<string, Job>, id: string, result: Record<string, unknown> | null, fail?: string): Job {
    const job: Job = { id, status: 'queued', stage: 'queued', progress: 0, error_message: null, result_json: result, polls: 0 };
    if (fail) Object.assign(job, { status: 'failed', error_message: fail });
    map.set(id, job);
    return job;
  }

  private poll(job: Job) {
    job.polls += 1;
    if (job.status === 'failed' || job.status === 'completed') return job;
    if (job.polls >= 2) Object.assign(job, { status: 'completed', stage: 'completed', progress: 100 });
    else Object.assign(job, { status: 'processing', stage: 'processing' });
    return job;
  }

  async request(remote: 'archlens' | 'adivirtus', req: RemoteRequest): Promise<RemoteResponse> {
    this.calls.push({ remote, method: req.method, path: req.path, idempotencyKey: req.idempotencyKey, body: req.body });
    const body = (req.body ?? {}) as any;
    if (remote === 'archlens') {
      const m = req.path.match(/^\/forge\/v1\/projects\/([A-Z0-9_]+)(\/.*)?$/);
      const rest = m?.[2] ?? '';
      if (req.method === 'PUT' && !rest) return this.ok({ project_id: 'prj_test', jira_project_key: m![1], name: body.name, created: true });
      if (req.method === 'POST' && rest === '/sources') {
        const prior = this.replay(req, 'src');
        if (prior) return this.ok({ source: { id: prior, label: 'x' }, job: this.jobs.get(`job_${prior}`), replayed: true }, 202);
        const sid = `src_${++this.n}`;
        this.idem.set(`src:${req.idempotencyKey}`, sid);
        return this.ok({ source: { id: sid, label: body.label ?? 'doc' }, job: this.job(this.jobs, `job_${sid}`, { items_created: 2 }), replayed: false }, 202);
      }
      const jobMatch = rest.match(/^\/jobs\/(.+)$/);
      if (req.method === 'GET' && jobMatch) {
        const job = this.jobs.get(decodeURIComponent(jobMatch[1]));
        return job ? this.ok(this.poll(job)) : this.ok({ detail: { error_code: 'job_not_found', message: 'Job not found in this project.' } }, 404);
      }
      if (req.method === 'GET' && rest === '/ledger') return this.ok(this.items);
      const itemMatch = rest.match(/^\/items\/(.+)$/);
      if (itemMatch) {
        const item = this.items.find((i) => i.id === decodeURIComponent(itemMatch[1]));
        if (!item) return this.ok({ detail: { error_code: 'ledger_item_not_found', message: 'Ledger item not found in this project.' } }, 404);
        if (req.method === 'PATCH') item.approval_status = body.approval_status;
        return this.ok({ ...item, evidence: [] });
      }
      if (req.method === 'GET' && rest === '/questions') return this.ok([]);
      if (rest === '/snapshots' && req.method === 'POST') {
        const prior = this.replay(req, 'snap');
        if (prior) return this.ok(this.snapshots.find((s) => s.id === prior), 201);
        const approved = this.items.filter((i) => i.approval_status === 'approved');
        if (!approved.length) return this.ok({ detail: { error_code: 'http_409', message: 'No approved items.' } }, 409);
        const snap = { id: `snp_${this.snapshots.length + 1}`, version: this.snapshots.length + 1, label: body.label ?? `Baseline v${this.snapshots.length + 1}`, snapshot_json: { items: approved }, created_at: '2026-12-21T09:00:00Z' };
        this.snapshots.push(snap);
        this.idem.set(`snap:${req.idempotencyKey}`, snap.id);
        return this.ok(snap, 201);
      }
      if (rest === '/snapshots') return this.ok(this.snapshots);
      if (req.method === 'POST' && rest === '/compare-jobs') {
        if (this.failNext.createCompareHttp) {
          const message = this.failNext.createCompareHttp;
          delete this.failNext.createCompareHttp;
          return this.ok({ detail: { error_code: 'InternalError', message } }, 503);
        }
        const prior = this.replay(req, 'cmp');
        if (prior) return this.ok({ job: this.jobs.get(prior), replayed: true }, 202);
        const fail = this.failNext.compare;
        delete this.failNext.compare;
        const job = this.job(this.jobs, `job_cmp_${++this.n}`, { change_report_id: report.id }, fail);
        this.idem.set(`cmp:${req.idempotencyKey}`, job.id);
        return this.ok({ job, replayed: false }, 202);
      }
      if (req.method === 'POST' && /^\/change-reports\/[^/]+\/client-reply$/.test(rest)) return this.ok({ draft: `Hi, thanks for the update (${body.language}).`, language: body.language, model: 'fake', note: 'AI draft.' });
      if (req.method === 'GET' && rest.startsWith('/change-reports/')) return this.ok(structuredClone(report));
    }
    if (remote === 'adivirtus') {
      if (req.method === 'POST' && req.path === '/forge/v1/capability-jobs') {
        const prior = this.replay(req, 'cap');
        if (prior) return this.ok({ job: this.capView(this.capJobs.get(prior)!), replayed: true }, 202);
        const fail = this.failNext.capability;
        delete this.failNext.capability;
        const job = this.job(this.capJobs, `cap_${++this.n}`, structuredClone(capability) as any, fail);
        this.idem.set(`cap:${req.idempotencyKey}`, job.id);
        return this.ok({ job: this.capView(job), replayed: false }, 202);
      }
      const capMatch = req.path.match(/^\/forge\/v1\/capability-jobs\/(.+)$/);
      if (req.method === 'GET' && capMatch) {
        const job = this.capJobs.get(decodeURIComponent(capMatch[1]));
        return job ? this.ok(this.capView(this.poll(job))) : this.ok({ error_code: 'job_not_found', message: 'Capability job not found.' }, 404);
      }
      if (req.method === 'GET' && req.path.startsWith('/forge/v1/team-analytics')) {
        if (this.analytics) return this.ok(this.analytics);
        return this.ok({ members: [], heatmap: [], distribution: [{ level: 'Expert', count: 0 }], critical_gaps: [], categories: [], without_evidence: [], unknown_members: [], gap_threshold: 70, evidence_points: 0 });
      }
      if (req.path === '/forge/v1/assessments' && req.method === 'POST') {
        const prior = this.replay(req, 'asm');
        if (prior) return this.ok({ assessment: this.assessments.get(prior), replayed: true }, 202);
        const id = `00000000-0000-4000-8000-${String(++this.n).padStart(12, '0')}`;
        const a = { id, account_id: body.account_id, requested_by: 'pm', title: body.title ?? '', context: body.context ?? '', skills: body.skills, status: 'ready', error_message: null, question_count: 1, created_at: '2026-12-21T09:00:00Z', submitted_at: null, result: null };
        this.assessments.set(id, a);
        this.idem.set(`asm:${req.idempotencyKey}`, id);
        return this.ok({ assessment: a, replayed: false }, 202);
      }
      if (req.path === '/forge/v1/assessments' && req.method === 'GET') return this.ok([...this.assessments.values()]);
      const asm = req.path.match(/^\/forge\/v1\/assessments\/([^/]+)(\/submit)?$/);
      if (asm) {
        const a = this.assessments.get(asm[1]);
        if (!a) return this.ok({ error_code: 'assessment_not_found', message: 'Assessment not found.' }, 404);
        if (asm[2]) {
          const replayed = a.status === 'submitted';
          Object.assign(a, { status: 'submitted', submitted_at: '2026-12-21T09:30:00Z', result: { skills: [], review: [] } });
          return this.ok({ assessment: a, replayed });
        }
        return this.ok({ ...a, questions: [{ id: 'q-1', skill_key: 'k', skill_name: 'Payment Systems', type: 'multiple_choice', difficulty: 'easy', question: 'Q?', options: ['a', 'b', 'c', 'd'] }] });
      }
      if (req.path === '/forge/v1/learning-paths' && req.method === 'POST') {
        const prior = this.replay(req, 'lp');
        if (prior) return this.ok({ path: this.paths.get(prior), replayed: true }, 202);
        const id = `00000000-0000-4000-9000-${String(++this.n).padStart(12, '0')}`;
        const path = { id, account_id: body.account_id, skill_name: body.skill_name, status: 'completed', stage: 'completed', error_message: null, source: 'fixture', current_competency: body.current_competency, target_competency: body.target_competency, context: body.context ?? '', path: { nodes: [{ node_number: 1, node_type: 'article' }, { node_number: 2, node_type: 'video' }] }, completed_nodes: [], progress_percent: 0, projected_competency: body.current_competency, created_at: '2026-12-21T09:00:00Z', updated_at: '2026-12-21T09:00:00Z' };
        this.paths.set(id, path);
        this.idem.set(`lp:${req.idempotencyKey}`, id);
        return this.ok({ path, replayed: false }, 202);
      }
      if (req.path === '/forge/v1/learning-paths' && req.method === 'GET') return this.ok([...this.paths.values()]);
      const lp = req.path.match(/^\/forge\/v1\/learning-paths\/([^/]+)(\/progress)?$/);
      if (lp) {
        const path = this.paths.get(lp[1]);
        if (!path) return this.ok({ error_code: 'path_not_found', message: 'Learning path not found.' }, 404);
        if (lp[2]) Object.assign(path, { completed_nodes: body.completed_nodes, progress_percent: (body.completed_nodes.length / 2) * 100, projected_competency: path.target_competency });
        return this.ok(path);
      }
      if (req.method === 'GET' && req.path === '/forge/v1/team-members') return this.ok(this.members);
      const member = req.path.match(/^\/forge\/v1\/team-members\/([^/]+)(\/skills)?$/);
      if (req.method === 'PUT' && member && !member[2]) {
        const id = decodeURIComponent(member[1]);
        if (!this.members.some((x) => x.account_id === id)) this.members.push({ account_id: id, display_name: body.display_name, adivirtus_user_id: null, skills: [] });
        return this.ok({ account_id: id, display_name: body.display_name, created: true });
      }
      if (req.method === 'PUT' && member?.[2]) return this.ok({ account_id: decodeURIComponent(member[1]), updated: body.skills.length });
      if (req.method === 'GET' && req.path === '/forge/v1/taxonomy') return this.ok([{ skill_id: 'payment_systems', name: 'Payment Systems', category: 'domain_knowledge', subcategory: 'fintech' }]);
    }
    return this.ok({ detail: { error_code: 'not_found', message: `No fake route for ${req.method} ${req.path}` } }, 404);
  }

  private capView(job: Job) {
    return { id: job.id, status: job.status, stage: job.stage, result: job.status === 'completed' ? job.result_json : null, error_message: job.error_message };
  }

  callsTo(pathPart: string) {
    return this.calls.filter((c) => c.path.includes(pathPart));
  }
}
