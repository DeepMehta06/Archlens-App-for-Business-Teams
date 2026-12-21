import { ReplyDraft } from '@/components/scopeFeatures';
import { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { ScopeFinding } from '../../../../src/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Loading, Quote, Section, Spinner } from '@/components/common';
import { api, newRequestId } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { changeTypeLabel, changeTypeVariant, when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

const STAGE_LABEL: Record<string, string> = { scope: 'Scope comparison (ArchLens)', capability: 'Team capability (AdiVirtus)', jira: 'Jira work items' };
const statusVariant = (s: string) => (s === 'completed' ? 'verified' : s === 'failed' ? 'danger' : s === 'running' || s === 'pending' ? 'info' : 'outline');

export function StageStrip({ view }: { view: any }) {
  const { setView, refreshOverview } = useApp();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function retry(stage: string) {
    setBusy(stage);
    setError('');
    try {
      const next = await api('retryStage', { analysisId: view.analysis.id, stage });
      setView(next);
      void refreshOverview();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="grid gap-2 md:grid-cols-3">
        {(['scope', 'capability', 'jira'] as const).map((name) => {
          const s = view.analysis.stages[name];
          return (
            <div key={name} className="rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{STAGE_LABEL[name]}</span>
                <Badge variant={statusVariant(s.status)}>{s.status}</Badge>
              </div>
              {(s.status === 'running' || s.status === 'pending') && <div className="mt-2"><Spinner label="Working…" /></div>}
              {s.status === 'skipped' && <p className="mt-1 text-xs text-muted-foreground">Not needed: nothing in this request changes scope.</p>}
              {s.error && (
                <div className="mt-2 text-xs text-danger">
                  {s.error.message}
                  <div className="mt-1">
                    <Button size="xs" variant="outline" disabled={busy === name} onClick={() => retry(name)}>
                      <RefreshCw /> Retry this step
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && <ErrorBox error={error} />}
      {view.analysis.status === 'partial' && (
        <p className="text-sm text-caution">Some steps failed. The results below use only what succeeded; missing parts are shown as unknown rather than guessed.</p>
      )}
    </div>
  );
}

export function Analysis({ baselineVersion }: { baselineVersion: number | null }) {
  const { analysisId, setAnalysisId, view, viewError, viewLoading, refreshOverview, goTab } = useApp();
  const list = useAsync(() => api<any[]>('listAnalyses'), [analysisId, view?.analysis.status]);
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState(() => newRequestId('an'));

  async function start() {
    setBusy(true);
    setError('');
    try {
      const result = await api('startAnalysis', { incomingText: text, label: label.trim() || undefined, requestId });
      setText('');
      setLabel('');
      setRequestId(newRequestId('an'));
      setAnalysisId(result.analysis.id);
      void refreshOverview();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Section title="New incoming change" hint={baselineVersion ? `Compared against frozen baseline v${baselineVersion}. Paste the client's message exactly as written.` : 'Freeze a baseline on the Scope Baseline tab first.'}>
        <div className="space-y-3 rounded-lg border p-4">
          <div className="space-y-1.5">
            <Label htmlFor="in-label">Label (optional)</Label>
            <Input id="in-label" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Client follow-up, 21 Dec" />
          </div>
          <Textarea rows={6} value={text} maxLength={50_000} onChange={(e) => setText(e.target.value)} aria-label="Incoming change request" placeholder="Paste the client's new request or message…" />
          {error && <ErrorBox error={error} />}
          <Button onClick={start} disabled={busy || !text.trim() || !baselineVersion}>
            <Search /> {busy ? 'Starting…' : 'Analyse change'}
          </Button>
        </div>
      </Section>

      <Section title="Analyses" hint="Pick one to inspect.">
        {list.loading && !list.data ? (
          <Loading rows={1} />
        ) : list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : (list.data ?? []).length === 0 ? (
          <Empty title="No analyses yet" />
        ) : (
          <div className="flex flex-wrap gap-2">
            {(list.data as any[]).map((a) => (
              <button
                key={a.id}
                onClick={() => setAnalysisId(a.id)}
                className={`rounded-lg border px-3 py-2 text-left text-sm hover:bg-accent ${a.id === analysisId ? 'border-primary bg-accent' : ''}`}
              >
                <div className="font-medium">{a.incomingLabel ?? 'Change request'}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={a.status === 'ready' ? 'verified' : a.status === 'failed' ? 'danger' : a.status === 'partial' ? 'caution' : 'info'}>{a.status}</Badge>
                  {when(a.createdAt)} · baseline v{a.snapshotVersion}
                </div>
              </button>
            ))}
          </div>
        )}
      </Section>

      {analysisId && (
        <div>
          {viewLoading && !view ? (
            <Loading />
          ) : viewError && !view ? (
            <ErrorBox error={viewError} />
          ) : view ? (
            <>
              <StageStrip view={view} />
              {view.analysis.status === 'failed' && <ErrorBox error="The scope comparison failed, so there is nothing to show yet. Retry the step above." />}
              {view.report && (
                <Section
                  title="What the client changed"
                  hint={`Report ${view.report.id.slice(0, 8)} · baseline v${view.report.snapshot_version ?? '?'} · ${view.report.findings.length} statement(s) checked`}
                  actions={view.outputs && <Button size="sm" onClick={() => goTab('impact')}>See delivery impact</Button>}
                >
                  <div className="space-y-3">
                    {view.report.findings.map((f) => <FindingCard key={f.index} finding={f} view={view} />)}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    ArchLens has no "removal" class. A removal shows up as a contradiction with an approved requirement and is flagged as "Needs clarification".
                  </p>
                </Section>
              )}
              {view.report && <ReplyDraft analysisId={view.analysis.id} />}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

function FindingCard({ finding: f, view }: { finding: ScopeFinding; view: any }) {
  const fid = `F${f.index + 1}`;
  const skills = (view.capability?.coverage.skills ?? []).filter((s: any) => s.required_by.includes(fid));
  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-mono-id text-xs text-muted-foreground">{fid}</span>
        <Badge variant={changeTypeVariant(f.scope_change_type)}>{changeTypeLabel[f.scope_change_type] ?? f.scope_change_type}</Badge>
        <Badge variant="outline">confidence: {f.confidence}</Badge>
        {!f.incoming_evidence.verified && f.incoming_evidence.quote && <Badge variant="caution">quote not verified</Badge>}
      </div>
      <p className="font-medium">{f.incoming_claim}</p>
      <p className="mt-1 text-sm text-muted-foreground">{f.explanation}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Client now says</div>
          {f.incoming_evidence.quote ? <Quote who={f.incoming_evidence.source_label ?? undefined}>{f.incoming_evidence.quote}</Quote> : <p className="text-sm text-muted-foreground">No verbatim quote available.</p>}
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Approved baseline says</div>
          {f.original_requirements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No matching approved requirement — this is new scope.</p>
          ) : (
            <div className="space-y-2">
              {f.original_requirements.map((r) => (
                <div key={r.id}>
                  <div className="text-xs"><span className="font-mono-id">{r.display_id}</span> {r.title}</div>
                  {r.evidence[0]?.quote ? <Quote who={r.evidence[0].speaker ?? undefined}>{r.evidence[0].quote}</Quote> : <p className="text-sm text-muted-foreground">{r.description}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {skills.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Needs skills:</span>
          {skills.map((s: any) => <Badge key={s.skill_key} variant="outline">{s.name} ≥{s.required_level}</Badge>)}
        </div>
      )}
    </div>
  );
}
