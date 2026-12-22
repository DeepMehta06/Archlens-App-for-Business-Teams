import { FileUpload } from '@/components/fileUpload';
import { baselineDocument, questionsDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useApp } from '@/lib/analysis';
import { useEffect, useState } from 'react';
import { Check, FilePlus2, Lock, X } from 'lucide-react';
import { questionMessage } from '../../../../src/domain/followup';
import { CopyButton } from '@/components/followup';
import { CHART, Columns, Panel, SplitBar, Waterfall } from '@/components/charts';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Loading, Quote, Section, Spinner, Stat, Stats } from '@/components/common';
import { api, newRequestId } from '@/lib/api';
import { waiting, when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

const approvalVariant = (a: string) => (a === 'approved' ? 'verified' : a === 'rejected' ? 'danger' : 'caution');
const approvalLabel = (a: string) => (a === 'needs_review' ? 'Needs review' : a[0].toUpperCase() + a.slice(1));
const evidenceVariant = (e: string) => (e === 'explicit' ? 'verified' : e === 'unknown' ? 'outline' : 'caution');

export function Scope({ project, onChanged }: { project: any; onChanged: () => void }) {
  const { project: ref } = useApp();
  const ledger = useAsync(() => api('ledger'), []);
  const baselines = useAsync(() => api('baselines'), []);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [approvalFilter, setApprovalFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState('');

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

  const visible = items.filter((i) => (!approvalFilter || i.approval_status === approvalFilter) && (!typeFilter || i.item_type === typeFilter));
  const types = [...new Set<string>(items.map((i) => i.item_type))].sort();

  return (
    <div>
      <ScopeOverview items={items} baselines={(baselines.data ?? []) as any[]} ready={!!ledger.data && !!baselines.data} />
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
          <DataTable
            rows={visible}
            rowKey={(i) => i.id}
            search={(i) => `${i.display_id} ${i.title} ${i.stated_by}`}
            searchLabel="Search requirements"
            toolbar={
              <>
                <div className="segmented" role="group" aria-label="Filter by review status">
                  {[[null, 'All'], ['approved', 'Approved'], ['needs_review', 'Needs review'], ['rejected', 'Rejected']].map(([id, label]) => (
                    <button type="button" key={label} aria-pressed={approvalFilter === id} onClick={() => setApprovalFilter(id)}>{label}</button>
                  ))}
                </div>
                <select className="field" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type">
                  <option value="">All types</option>
                  {types.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </>
            }
            columns={[
              { id: 'id', label: 'ID', sort: (i) => i.display_id, cell: (i) => <span className="font-mono-id whitespace-nowrap">{i.display_id}</span> },
              { id: 'title', label: 'Requirement', sort: (i) => i.title.toLowerCase(), cell: (i) => (
                <>
                  <button type="button" className="border-0 bg-transparent p-0 text-left font-medium hover:underline" onClick={() => setDetailId(i.id)}>{i.title}</button>
                  <span className="block text-xs text-muted-foreground">{i.evidence_verified}/{i.evidence_total} quotes verified · said by {i.stated_by || 'unknown'}{i.open_questions > 0 && ` · ${i.open_questions} open question(s)`}</span>
                </>
              ) },
              { id: 'type', label: 'Type', sort: (i) => i.item_type, cell: (i) => <div className="flex flex-wrap gap-1"><Badge variant="outline">{i.item_type}</Badge><Badge variant={evidenceVariant(i.evidence_status)}>{i.evidence_status}</Badge></div> },
              { id: 'status', label: 'Status', sort: (i) => i.approval_status, cell: (i) => <Badge variant={approvalVariant(i.approval_status)}>{approvalLabel(i.approval_status)}</Badge> },
              { id: 'actions', label: 'Review', cell: (i) => (
                <div className="flex gap-1">
                  <Button size="xs" variant="outline" disabled={busyId === i.id || i.approval_status === 'approved'} onClick={() => review(i.id, 'approved')}><Check /> Approve</Button>
                  <Button size="xs" variant="outline" disabled={busyId === i.id || i.approval_status === 'rejected'} onClick={() => review(i.id, 'rejected')}><X /> Reject</Button>
                </div>
              ) },
            ]}
          />
        )}
      </Section>

      {questions.length > 0 && (
        <Section
          title="Open questions"
          hint="Things the client has not made clear. Confirm them before freezing the baseline."
          actions={<div className="flex max-w-full flex-wrap justify-end gap-2"><CopyButton label="Copy questions for client" getText={() => questionMessage(questions)} />{ref && <DocumentActions getDoc={() => questionsDocument({ project: ref, generatedAt: new Date().toISOString(), questions })} />}</div>}
        >
          <ul className="space-y-2">
            {questions.map((q) => (
              <li key={q.id} className="rounded-lg border p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant={q.priority === 'high' ? 'danger' : 'caution'}>{q.priority}</Badge>
                  <span className="font-medium">{q.question}</span>
                  {q.created_at && <span className="ml-auto shrink-0 text-xs text-muted-foreground">open {waiting(q.created_at)}</span>}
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
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <Badge variant="info" className="mr-2">v{s.version}</Badge>
                  {s.label} · {s.snapshot_json.items.length} requirement(s)
                </span>
                <span className="ml-auto text-xs text-muted-foreground">{when(s.created_at)}</span>
                {ref && <span className="flex flex-wrap justify-end gap-2"><DocumentActions getDoc={() => baselineDocument({ project: ref, generatedAt: new Date().toISOString(), snapshot: s })} /></span>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ItemDialog itemId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

/** The frozen baseline against what is approved in the ledger right now. */
function ScopeOverview({ items, baselines, ready }: { items: any[]; baselines: any[]; ready: boolean }) {
  const ordered = [...baselines].sort((a, b) => a.version - b.version);
  const [picked, setPicked] = useState<number | null>(null);
  if (!ready || items.length === 0) return null;
  const base = ordered.find((s) => s.version === picked) ?? ordered.at(-1);
  const approved = items.filter((i) => i.approval_status === 'approved');
  const frozen: any[] = base?.snapshot_json.items ?? [];
  const before = new Map(frozen.map((i) => [i.display_id, i]));
  const now = new Set(approved.map((i) => i.display_id));
  const added = approved.filter((i) => !before.has(i.display_id));
  const removed = frozen.filter((i) => !now.has(i.display_id));
  const modified = approved.filter((i) => before.has(i.display_id) && (before.get(i.display_id).title !== i.title || (i.description !== undefined && before.get(i.display_id).description !== i.description)));
  const byType = [...new Set<string>(items.map((i) => i.item_type))].sort();
  const palette = [CHART.eucalyptus, CHART.copper, CHART.sage, CHART.amber, CHART.grey];
  const changed = [...added.map((i) => ({ ...i, how: 'Added' })), ...modified.map((i) => ({ ...i, how: 'Modified' })), ...removed.map((i) => ({ ...i, how: 'Removed' }))];

  return (
    <div>
      {base && (
        <>
          <div className="toolbar">
            <label className="text-[13px] text-muted-foreground" htmlFor="base-version">Compare with baseline</label>
            <select id="base-version" className="field" value={base.version} onChange={(e) => setPicked(Number(e.target.value))}>
              {[...ordered].reverse().map((s) => <option key={s.id} value={s.version}>v{s.version} {s.label}</option>)}
            </select>
          </div>
          <Stats>
            <Stat label="In the baseline" value={frozen.length} note={`Frozen ${when(base.created_at)}`} />
            <Stat label="Approved now" value={approved.length} note={`${items.length} in the ledger`} />
            <Stat label="Added since" tone={added.length ? 'warning' : 'neutral'} value={added.length} note="Approved, not frozen" />
            <Stat label="Modified since" tone={modified.length ? 'warning' : 'neutral'} value={modified.length} note="Wording changed" />
            <Stat label="Removed since" tone={removed.length ? 'critical' : 'neutral'} value={removed.length} note="No longer approved" />
          </Stats>
        </>
      )}
      <div className="grid-3">
        {base && (
          <Panel title="Baseline to current" hint="Approved requirements added and removed since the freeze.">
            <Waterfall steps={[{ name: `v${base.version}`, delta: frozen.length, total: true }, { name: 'Added', delta: added.length }, { name: 'Removed', delta: -removed.length }, { name: 'Now', delta: approved.length, total: true }]} height={190} />
          </Panel>
        )}
        {ordered.length > 0 && (
          <Panel title="Scope over versions">
            <Columns label="Requirements per baseline version" data={ordered.map((s) => ({ name: `v${s.version}`, count: s.snapshot_json.items.length }))} series={[{ key: 'count', name: 'Requirements', color: CHART.sage }]} height={190} />
          </Panel>
        )}
        <Panel title="By requirement type" hint="Everything in the ledger.">
          <SplitBar parts={byType.map((t, i) => ({ id: t, label: t, value: items.filter((x) => x.item_type === t).length, color: palette[i % palette.length] }))} />
        </Panel>
      </div>
      {changed.length > 0 && (
        <Section title="Changed since the baseline">
          <ul className="m-0 list-none divide-y rounded-[10px] border bg-surface p-0 text-[13px]">
            {changed.map((c) => (
              <li key={`${c.how}-${c.display_id}`} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <Badge variant={c.how === 'Removed' ? 'danger' : c.how === 'Added' ? 'insight' : 'caution'}>{c.how}</Badge>
                <span className="font-mono-id">{c.display_id}</span>
                <span>{c.title}</span>
                {c.how === 'Modified' && <span className="w-full text-xs text-muted-foreground">Was: {before.get(c.display_id).title}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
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
        <FileUpload maxChars={200_000} onText={(spoken) => setText((current) => (current.trim() ? `${current.trimEnd()}\n${spoken}` : spoken))} />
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
