import { useEffect, useState } from 'react';
import { Check, FilePlus2, Lock, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Loading, Quote, Section, Spinner } from '@/components/common';
import { api, newRequestId } from '@/lib/api';
import { when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

const approvalVariant = (a: string) => (a === 'approved' ? 'verified' : a === 'rejected' ? 'danger' : 'caution');
const approvalLabel = (a: string) => (a === 'needs_review' ? 'Needs review' : a[0].toUpperCase() + a.slice(1));
const evidenceVariant = (e: string) => (e === 'explicit' ? 'verified' : e === 'unknown' ? 'outline' : 'caution');

export function Scope({ project, onChanged }: { project: any; onChanged: () => void }) {
  const ledger = useAsync(() => api('ledger'), []);
  const baselines = useAsync(() => api('baselines'), []);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function review(itemId: string, approval: string) {
    setBusyId(itemId);
    setError('');
    try {
      await api('setApproval', { itemId, approval });
      await ledger.reload();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const items: any[] = ledger.data?.items ?? [];
  const questions: any[] = ledger.data?.questions ?? [];
  const approved = items.filter((i) => i.approval_status === 'approved').length;

  return (
    <div>
      <AddDocument project={project} onDone={() => { void ledger.reload(); onChanged(); }} />
      {error && <div className="mb-4"><ErrorBox error={error} /></div>}

      <Section title="Requirement ledger" hint="Every requirement is backed by a verbatim quote from the client. Only requirements you approve enter the baseline.">
        {ledger.loading && !ledger.data ? (
          <Loading />
        ) : ledger.error ? (
          <ErrorBox error={ledger.error} onRetry={ledger.reload} />
        ) : items.length === 0 ? (
          <Empty title="No requirements yet">Add a scope document or chat export above. ArchLens extracts requirements and checks every quote against the source.</Empty>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-3 border-b px-3 py-2.5 last:border-b-0">
                <button className="min-w-0 flex-1 text-left" onClick={() => setDetailId(item.id)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-id text-xs text-muted-foreground">{item.display_id}</span>
                    <span className="font-medium">{item.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="outline">{item.item_type}</Badge>
                    <Badge variant={evidenceVariant(item.evidence_status)}>{item.evidence_status}</Badge>
                    <span className="text-muted-foreground">
                      {item.evidence_verified}/{item.evidence_total} quotes verified · said by {item.stated_by || 'unknown'}
                      {item.open_questions > 0 && ` · ${item.open_questions} open question(s)`}
                    </span>
                  </div>
                </button>
                <Badge variant={approvalVariant(item.approval_status)}>{approvalLabel(item.approval_status)}</Badge>
                <div className="flex gap-1">
                  <Button size="xs" variant="outline" disabled={busyId === item.id || item.approval_status === 'approved'} onClick={() => review(item.id, 'approved')}>
                    <Check /> Approve
                  </Button>
                  <Button size="xs" variant="outline" disabled={busyId === item.id || item.approval_status === 'rejected'} onClick={() => review(item.id, 'rejected')}>
                    <X /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {questions.length > 0 && (
        <Section title="Open questions" hint="Things the client has not made clear. Confirm them before freezing the baseline.">
          <ul className="space-y-2">
            {questions.map((q) => (
              <li key={q.id} className="rounded-lg border p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant={q.priority === 'high' ? 'danger' : 'caution'}>{q.priority}</Badge>
                  <span className="font-medium">{q.question}</span>
                </div>
                <p className="mt-1 text-muted-foreground">{q.reason}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Freeze project={project} approved={approved} onDone={() => { void baselines.reload(); onChanged(); }} />

      <Section title="Frozen baselines" hint="A baseline is the signed-off scope. Changes are always compared against one.">
        {baselines.loading && !baselines.data ? (
          <Loading rows={1} />
        ) : baselines.error ? (
          <ErrorBox error={baselines.error} onRetry={baselines.reload} />
        ) : (baselines.data ?? []).length === 0 ? (
          <Empty title="No baseline frozen yet" />
        ) : (
          <ul className="divide-y rounded-lg border">
            {[...(baselines.data as any[])].sort((a, b) => b.version - a.version).map((s) => (
              <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <span>
                  <Badge variant="info" className="mr-2">v{s.version}</Badge>
                  {s.label} · {s.snapshot_json.items.length} requirement(s)
                </span>
                <span className="text-xs text-muted-foreground">{when(s.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ItemDialog itemId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

function AddDocument({ project, onDone }: { project: any; onDone: () => void }) {
  const [text, setText] = useState('');
  const [label, setLabel] = useState('Client conversation');
  const [me, setMe] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(() => newRequestId('doc'));

  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    const poll = async () => {
      try {
        const next = await api('scopeJob', { jobId });
        if (stop) return;
        setJob(next);
        if (next.status === 'completed' || next.status === 'failed') {
          if (next.status === 'completed') {
            setText('');
            setRequestId(newRequestId('doc'));
            onDone();
          }
          return;
        }
      } catch (err) {
        if (stop) return;
        setError(errorMessage(err));
        return;
      }
      setTimeout(() => !stop && void poll(), 1500);
    };
    void poll();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  async function submit() {
    setBusy(true);
    setError('');
    setJob(null);
    try {
      const result = await api('addScopeDocument', { text, label: label.trim() || 'Scope document', me: me.trim() || undefined, requestId });
      setJobId(result.job.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const working = busy || (!!jobId && job && job.status !== 'completed' && job.status !== 'failed') || (!!jobId && !job && !error);

  return (
    <Section title="Add scope source" hint={`Paste the agreed requirements, a client email or a WhatsApp export for ${project.name}. ArchLens extracts requirements and verifies every quote.`}>
      <div className="space-y-3 rounded-lg border p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="doc-label">Label</Label>
            <Input id="doc-label" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-me">Your name in the chat (optional)</Label>
            <Input id="doc-me" value={me} maxLength={120} onChange={(e) => setMe(e.target.value)} />
          </div>
        </div>
        <Textarea rows={8} value={text} maxLength={200_000} onChange={(e) => setText(e.target.value)} placeholder="Paste the conversation or document text here…" aria-label="Scope document text" />
        {error && <ErrorBox error={error} />}
        {job?.status === 'failed' && <ErrorBox error={job.error_message || 'Extraction failed. Try again.'} />}
        {job && job.status !== 'failed' && job.status !== 'completed' && <Spinner label={`Extracting requirements… ${job.stage}`} />}
        {job?.status === 'completed' && <p className="text-sm text-verified">Extraction finished. Review the requirements below.</p>}
        <Button onClick={submit} disabled={!text.trim() || working}>
          <FilePlus2 /> Extract requirements
        </Button>
      </div>
    </Section>
  );
}

function Freeze({ project, approved, onDone }: { project: any; approved: number; onDone: () => void }) {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [requestId, setRequestId] = useState(() => newRequestId('freeze'));

  async function freeze() {
    setBusy(true);
    setError('');
    setDone('');
    try {
      const snap = await api('freezeBaseline', { label: label.trim() || undefined, requestId });
      setDone(`Baseline v${snap.version} frozen with ${snap.snapshot_json.items.length} approved requirement(s).`);
      setRequestId(newRequestId('freeze'));
      setLabel('');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Freeze baseline" hint={`${approved} approved requirement(s) will be locked as the signed-off scope for ${project.name}.`}>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border p-4">
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="freeze-label">Baseline label (optional)</Label>
          <Input id="freeze-label" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Signed-off scope" />
        </div>
        <Button onClick={freeze} disabled={busy || approved === 0}>
          <Lock /> {busy ? 'Freezing…' : 'Freeze baseline'}
        </Button>
        {approved === 0 && <p className="w-full text-xs text-muted-foreground">Approve at least one requirement first.</p>}
        {error && <div className="w-full"><ErrorBox error={error} /></div>}
        {done && <p className="w-full text-sm text-verified">{done}</p>}
      </div>
    </Section>
  );
}

function ItemDialog({ itemId, onClose }: { itemId: string | null; onClose: () => void }) {
  const detail = useAsync(() => (itemId ? api('ledgerItem', { itemId }) : Promise.resolve(null)), [itemId]);
  const work = useAsync(() => (itemId ? api('workItems') : Promise.resolve(null)), [itemId]);
  const [issueKey, setIssueKey] = useState('');
  const [error, setError] = useState('');

  async function link(unlink: boolean, key: string) {
    setError('');
    try {
      await api('linkRequirement', { requirementId: itemId, issueKey: key, unlink });
      setIssueKey('');
      await detail.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const item = detail.data?.item;
  const linked: string[] = detail.data?.jiraIssues ?? [];
  const issues: any[] = work.data?.issues ?? [];

  return (
    <Dialog open={!!itemId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? `${item.display_id} · ${item.title}` : 'Requirement'}</DialogTitle>
          <DialogDescription>{item?.description}</DialogDescription>
        </DialogHeader>
        {detail.loading && !item ? (
          <Loading rows={2} />
        ) : detail.error ? (
          <ErrorBox error={detail.error} onRetry={detail.reload} />
        ) : item ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={approvalVariant(item.approval_status)}>{approvalLabel(item.approval_status)}</Badge>
              <Badge variant={evidenceVariant(item.evidence_status)}>{item.evidence_status}</Badge>
              <Badge variant="outline">{item.item_type}</Badge>
              <Badge variant="outline">risk: {item.risk_level}</Badge>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Evidence</h3>
              {item.evidence.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quotes recorded.</p>
              ) : (
                <div className="space-y-2">
                  {item.evidence.map((e: any) => (
                    <div key={e.id}>
                      <Quote who={[e.speaker, e.source_label].filter(Boolean).join(' · ')}>{e.quote ?? 'No quote'}</Quote>
                      <div className="mt-1 flex gap-1.5 text-xs">
                        <Badge variant={e.verification_status === 'verified' ? 'verified' : 'caution'}>{e.verification_status}</Badge>
                        {e.verification_note && <span className="text-muted-foreground">{e.verification_note}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Linked Jira issues</h3>
              <p className="mb-2 text-xs text-muted-foreground">Links make the impact analysis exact. Without a link, issues are only matched by wording and labelled as a text match.</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {linked.length === 0 && <span className="text-sm text-muted-foreground">None linked.</span>}
                {linked.map((k) => (
                  <Badge key={k} variant="info" className="gap-1">
                    {k}
                    <button aria-label={`Unlink ${k}`} className="ml-1" onClick={() => link(true, k)}>
                      <X />
                    </button>
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Jira issue to link"
                  className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
                  value={issueKey}
                  onChange={(e) => setIssueKey(e.target.value)}
                >
                  <option value="">Choose an issue…</option>
                  {issues.filter((i) => !linked.includes(i.key)).map((i) => (
                    <option key={i.key} value={i.key}>{i.key} — {i.summary}</option>
                  ))}
                </select>
                <Button size="sm" disabled={!issueKey} onClick={() => link(false, issueKey)}>Link</Button>
              </div>
              {error && <div className="mt-2"><ErrorBox error={error} /></div>}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
