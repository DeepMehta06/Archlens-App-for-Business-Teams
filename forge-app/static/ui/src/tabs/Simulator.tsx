import { planDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Gavel, RefreshCw } from 'lucide-react';
import { awaitingClient } from '../../../../src/domain/followup';
import type { Scenario } from '../../../../src/domain/scenarios';
import { DecisionFollowUp } from '@/components/followup';
import { CHART, Columns, HBars, Panel } from '@/components/charts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Loading, ProvChip, Section } from '@/components/common';
import { api, newRequestId } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { skillStatusLabel, skillStatusVariant, valueText, when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';
import { RiskList } from './Impact';
import { StageStrip } from './Analysis';

const num = (s: string): number | undefined => (s.trim() === '' || Number.isNaN(Number(s)) ? undefined : Math.max(0, Number(s)));

export function Simulator() {
  const { project, view, setView, analysisId, goTab, refreshOverview } = useApp();
  if (!analysisId || !view) return <Empty title="No analysis selected">Open one on the <button className="text-primary underline" onClick={() => goTab('analysis')}>Change Analysis</button> tab.</Empty>;
  const outputs = view.outputs;
  return (
    <div>
      <StageStrip view={view} />
      {!outputs ? (
        <Empty title="Plans are not available yet">They are computed once the scope comparison has finished.</Empty>
      ) : (
        <>
          <Assumptions view={view} onSaved={(v) => { setView(v); }} />
          <Plans outputs={outputs} actions={project && <div className="flex flex-wrap justify-end gap-2"><DocumentActions getDoc={() => planDocument({ project, generatedAt: new Date().toISOString(), analysis: view.analysis, report: view.report, ...outputs })} /></div>} />
          <Decide view={view} onDecided={async () => { setView(await api('getAnalysis', { analysisId })); void refreshOverview(); }} />
        </>
      )}
    </div>
  );
}

function Assumptions({ view, onSaved }: { view: any; onSaved: (v: any) => void }) {
  const a = view.analysis.assumptions ?? {};
  const changes: any[] = view.outputs.impact.changes;
  const skills: any[] = view.capability?.coverage.skills ?? [];
  const ledger = useAsync(() => api('ledger'), []);
  const [effort, setEffort] = useState<Record<string, string>>({});
  const [capacity, setCapacity] = useState('');
  const [added, setAdded] = useState('');
  const [target, setTarget] = useState('');
  const [deferredEffort, setDeferredEffort] = useState('');
  const [specialists, setSpecialists] = useState<string[]>([]);
  const [deferred, setDeferred] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [included, setIncluded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setEffort(Object.fromEntries(Object.entries(a.effortDays ?? {}).map(([k, v]) => [k, String(v)])));
    setCapacity(a.capacityDaysPerWeek?.toString() ?? '');
    setAdded(a.addedCapacityDaysPerWeek?.toString() ?? '');
    setTarget(a.targetWeeks?.toString() ?? '');
    setDeferredEffort(a.deferredEffortDays?.toString() ?? '');
    setSpecialists(a.specialistSkills ?? []);
    setDeferred(a.deferredRequirementIds ?? []);
    setOverrides(Object.fromEntries(Object.entries(a.skillOverrides ?? {}).map(([k, v]) => [k, String(v)])));
    setIncluded(a.includedFindingIds ?? changes.map((c) => c.findingId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.analysis.id]);

  async function save() {
    setBusy(true);
    setError('');
    const assumptions: Record<string, unknown> = {};
    const effortDays = Object.fromEntries(Object.entries(effort).flatMap(([k, v]) => (num(v) === undefined ? [] : [[k, num(v)]])));
    if (Object.keys(effortDays).length) assumptions.effortDays = effortDays;
    if (num(capacity) !== undefined) assumptions.capacityDaysPerWeek = num(capacity);
    if (num(added) !== undefined) assumptions.addedCapacityDaysPerWeek = num(added);
    if (num(target) !== undefined) assumptions.targetWeeks = num(target);
    if (num(deferredEffort) !== undefined) assumptions.deferredEffortDays = num(deferredEffort);
    if (specialists.length) assumptions.specialistSkills = specialists;
    if (deferred.length) assumptions.deferredRequirementIds = deferred;
    const so = Object.fromEntries(Object.entries(overrides).flatMap(([k, v]) => (num(v) === undefined ? [] : [[k, Math.min(100, Math.round(num(v)!))]])));
    if (Object.keys(so).length) assumptions.skillOverrides = so;
    if (included.length !== changes.length) assumptions.includedFindingIds = included;
    try {
      onSaved(await api('updateAssumptions', { analysisId: view.analysis.id, assumptions }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const gapSkills = skills.filter((s) => s.status !== 'covered');
  const approved: any[] = (ledger.data?.items ?? []).filter((i: any) => i.approval_status === 'approved');

  return (
    <Section title="Your assumptions" hint="Every figure below is yours. Leave a field empty to keep that result Unknown. ArchLens will not estimate effort or capacity for you.">
      <div className="space-y-4 rounded-lg border p-4">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Effort per change (person-days)</h3>
          <div className="grid gap-2 md:grid-cols-2">
            {changes.map((c) => (
              <div key={c.findingId} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <input type="checkbox" aria-label={`Include ${c.findingId}`} checked={included.includes(c.findingId)} onChange={() => toggle(included, setIncluded, c.findingId)} />
                <span className="font-mono-id text-xs">{c.findingId}</span>
                <span className="min-w-0 flex-1 truncate" title={c.claim}>{c.claim}</span>
                <Input className="w-20" type="number" min={0} aria-label={`Effort for ${c.findingId}`} value={effort[c.findingId] ?? ''} onChange={(e) => setEffort((s) => ({ ...s, [c.findingId]: e.target.value }))} placeholder="days" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Field id="cap" label="Team capacity (days/week)" value={capacity} onChange={setCapacity} />
          <Field id="added" label="Added capacity, Plan A (days/week)" value={added} onChange={setAdded} />
          <Field id="deff" label="Effort moved to Phase 2, Plan B (days)" value={deferredEffort} onChange={setDeferredEffort} />
          <Field id="target" label="Target (weeks)" value={target} onChange={setTarget} />
        </div>
        {gapSkills.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Bring in a specialist for (Plan A)</h3>
            <div className="flex flex-wrap gap-2">
              {gapSkills.map((s) => (
                <label key={s.skill_key} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                  <input type="checkbox" checked={specialists.includes(s.name)} onChange={() => toggle(specialists, setSpecialists, s.name)} /> {s.name}
                </label>
              ))}
            </div>
          </div>
        )}
        {skills.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">What if someone were trained? Override a skill level (0–100)</h3>
            <div className="grid gap-2 md:grid-cols-3">
              {skills.map((s) => (
                <div key={s.skill_key} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name} <span className="text-xs text-muted-foreground">(needs {s.required_level})</span></span>
                  <Input className="w-20" type="number" min={0} max={100} aria-label={`Override ${s.name}`} value={overrides[s.skill_key] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, [s.skill_key]: e.target.value }))} />
                </div>
              ))}
            </div>
          </div>
        )}
        {approved.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Move baseline items to Phase 2 (Plan B)</h3>
            <div className="flex flex-wrap gap-2">
              {approved.map((i) => (
                <label key={i.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                  <input type="checkbox" checked={deferred.includes(i.id)} onChange={() => toggle(deferred, setDeferred, i.id)} /> <span className="font-mono-id text-xs">{i.display_id}</span> {i.title}
                </label>
              ))}
            </div>
          </div>
        )}
        {error && <ErrorBox error={error} />}
        <Button onClick={save} disabled={busy}><RefreshCw /> {busy ? 'Recomputing…' : 'Recompute plans'}</Button>
      </div>
    </Section>
  );
}

function Field({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={0} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Plans({ outputs, actions }: { outputs: any; actions: ReactNode }) {
  const rec = outputs.recommendation;
  return (
    <Section title="Decision plans" hint="Four ways to respond. The suggestion is rule-based; you decide." actions={actions}>
      <div className="insight mb-3 p-3 text-[13px]">
        <strong>Rule-based suggestion: Plan {rec.scenarioId}.</strong>
        <ul className="mt-1 list-disc pl-5">{rec.reasons.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
        <p className="mt-1 text-xs text-muted-foreground">Fewest uncovered skills, then lowest risk score, then C, A, B. It does not know your client or budget.</p>
      </div>
      <Comparison scenarios={outputs.scenarios} suggested={rec.scenarioId} />
      <div className="grid gap-3 lg:grid-cols-2">
        {(outputs.scenarios as Scenario[]).map((s) => <PlanCard key={s.id} s={s} suggested={s.id === rec.scenarioId} />)}
      </div>
    </Section>
  );
}

function Comparison({ scenarios, suggested }: { scenarios: Scenario[]; suggested: string }) {
  const number = (v: { value: unknown }) => (typeof v.value === 'number' ? v.value : null);
  const rows: Array<[string, (s: Scenario) => any]> = [
    ['Extra effort (days)', (s) => s.timeline.effortDays],
    ['Extra time (weeks)', (s) => s.timeline.weeks],
    ['Within target', (s) => s.timeline.withinTarget],
    ['Skills covered', (s) => s.skills.covered],
    ['Skills uncovered', (s) => s.skills.uncovered],
    ['Skills not assessed', (s) => s.skills.unknown],
  ];
  return (
    <div className="mb-4">
      <div className="grid-3">
        <Panel title="Skill coverage by plan">
          <Columns label="Skills covered, uncovered and not assessed for each plan" data={scenarios.map((s) => ({ name: `Plan ${s.id}`, covered: number(s.skills.covered), uncovered: number(s.skills.uncovered), unknown: number(s.skills.unknown) }))} series={[{ key: 'covered', name: 'Covered', color: CHART.eucalyptus }, { key: 'uncovered', name: 'Uncovered', color: CHART.critical }, { key: 'unknown', name: 'Not assessed', color: CHART.grey }]} height={180} />
        </Panel>
        <Panel title="Extra time" hint="Unknown until effort and capacity are entered.">
          <HBars format={(v) => `${Math.round(v * 10) / 10} wk`} data={scenarios.map((s) => ({ id: s.id, label: `Plan ${s.id}`, value: number(s.timeline.weeks), color: s.id === suggested ? CHART.eucalyptus : CHART.sage }))} />
        </Panel>
        <Panel title="Risk exposure" hint="Risks the rules raise for each plan.">
          <HBars data={scenarios.map((s) => ({ id: s.id, label: `Plan ${s.id}`, value: s.risks.length, color: s.risks.some((r) => r.severity === 'high') ? CHART.critical : CHART.amber, note: s.risks.map((r) => r.title).join('; ') }))} />
        </Panel>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Measure</TableHead>
            {scenarios.map((s) => <TableHead key={s.id}>Plan {s.id}{s.id === suggested ? ' (suggested)' : ''}<span className="block font-normal">{s.name}</span></TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([label, pick]) => (
            <TableRow key={label}>
              <TableCell>{label}</TableCell>
              {scenarios.map((s) => <TableCell key={s.id}><span className="mr-1.5 font-medium">{valueText(pick(s))}</span><ProvChip v={pick(s)} /></TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function PlanCard({ s, suggested }: { s: Scenario; suggested: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${suggested ? 'border-primary' : ''}`}>
      <div className="flex items-center gap-2">
        <Badge variant={suggested ? 'default' : 'outline'}>Plan {s.id}</Badge>
        <h3 className="font-semibold">{s.name}</h3>
        {suggested && <Badge variant="info">suggested</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <Row label="Skills covered" v={s.skills.covered} />
        <Row label="Skills uncovered" v={s.skills.uncovered} />
        <Row label="Skills not assessed" v={s.skills.unknown} />
        <Row label="Extra effort (days)" v={s.timeline.effortDays} />
        <Row label="Extra time (weeks)" v={s.timeline.weeks} />
        <Row label="Within target" v={s.timeline.withinTarget} />
      </dl>
      {s.milestones.length > 0 && (
        <div className="mt-3 text-sm">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Milestones</div>
          {s.milestones.map((m) => (
            <div key={m.name} className="mt-1">
              {m.name}: {m.findingIds.join(', ') || 'nothing'} · {valueText(m.weeks, ' wk')} {m.blockedBySkills.length > 0 && <span className="text-danger">blocked by {m.blockedBySkills.join(', ')}</span>}
            </div>
          ))}
        </div>
      )}
      {s.skills.outcomes.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {s.skills.outcomes.map((o) => <Badge key={o.skillKey} variant={skillStatusVariant(o.outcome)} title={o.reason}>{o.skill}: {skillStatusLabel[o.outcome]}</Badge>)}
        </div>
      )}
      {(s.scope.deferredChanges.length > 0 || s.scope.deferredBaseline.length > 0) && (
        <p className="mt-2 text-xs text-muted-foreground">Deferred: {[...s.scope.deferredChanges, ...s.scope.deferredBaseline].join(', ')}</p>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium">Risks ({s.risks.length}) and how this was calculated</summary>
        <div className="mt-2"><RiskList risks={s.risks} /></div>
        <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">{s.trace.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </details>
    </div>
  );
}

function Row({ label, v }: { label: string; v: any }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-2 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-1.5 font-medium">{valueText(v)} <ProvChip v={v} /></dd>
    </div>
  );
}

function Decide({ view, onDecided }: { view: any; onDecided: () => Promise<void> }) {
  const outputs = view.outputs;
  const status = view.analysis.status;
  const work = useAsync(() => api('workItems'), []);
  const affected: string[] = useMemo(() => [...new Set<string>(outputs.impact.changes.flatMap((c: any) => c.affectedIssues.map((i: any) => i.key)))], [outputs]);
  const [scenario, setScenario] = useState<string>(outputs.recommendation.scenarioId);
  const [outcome, setOutcome] = useState('approved');
  const [notes, setNotes] = useState('');
  const [createCr, setCreateCr] = useState(true);
  const [summary, setSummary] = useState('');
  const [issueTypeId, setIssueTypeId] = useState('');
  const [links, setLinks] = useState<string[]>(affected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState(() => newRequestId('dec'));
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setScenario(outputs.recommendation.scenarioId);
    setLinks(affected);
  }, [view.analysis.id, outputs.recommendation.scenarioId, affected]);
  useEffect(() => {
    if (!summary) setSummary(`Scope change: ${view.analysis.incomingLabel ?? 'client request'}`.slice(0, 250));
  }, [view.analysis.incomingLabel, summary]);
  useEffect(() => {
    const types: any[] = work.data?.issueTypes ?? [];
    if (!issueTypeId && types.length) setIssueTypeId((types.find((t) => t.name === 'Task') ?? types[0]).id);
  }, [work.data, issueTypeId]);

  const decisions: any[] = view.decisions;
  const types: any[] = work.data?.issueTypes ?? [];
  const wantsCr = outcome === 'approved' && createCr;
  const ready = status === 'ready' || status === 'partial';
  const awaiting = new Set(awaitingClient(view.decisions).map((d) => d.id));

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const payload: Record<string, unknown> = { analysisId: view.analysis.id, scenarioId: scenario, outcome, notes, requestId };
      if (wantsCr) payload.changeRequest = { issueTypeId, summary: summary.trim(), linkIssueKeys: links };
      await api('recordDecision', payload);
      setRequestId(newRequestId('dec'));
      setNotes('');
      setConfirming(false);
      await onDecided();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function retryJira(id: string) {
    setError('');
    try {
      await api('retryDecisionJira', { decisionId: id });
      await onDecided();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Section title="Your decision" hint="Nothing is written to Jira until you confirm here. ArchLens and Rovo never approve scope on their own.">
      {decisions.length > 0 && (
        <ul className="mb-4 space-y-2">
          {decisions.map((d) => (
            <li key={d.id} className="rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={d.outcome === 'approved' ? 'verified' : d.outcome === 'rejected' ? 'danger' : 'caution'}>Plan {d.scenarioId} · {d.outcome.replace('_', ' ')}</Badge>
                <span className="text-xs text-muted-foreground">{when(d.decidedAt)}</span>
                {d.jira.status === 'created' && <Badge variant="info">Jira {d.jira.issueKey}</Badge>}
                {d.jira.status === 'failed' && (
                  <>
                    <Badge variant="danger">Jira failed</Badge>
                    <Button size="xs" variant="outline" onClick={() => retryJira(d.id)}><RefreshCw /> Retry Jira</Button>
                  </>
                )}
              </div>
              {d.notes && <p className="mt-1">{d.notes}</p>}
              {d.jira.error && <p className="mt-1 text-xs text-danger">{d.jira.error}</p>}
              <DecisionFollowUp decision={d} awaiting={awaiting.has(d.id)} onChanged={onDecided} />
            </li>
          ))}
        </ul>
      )}
      {!ready ? (
        <Empty title="Waiting for the analysis">You can decide once the analysis is ready.</Empty>
      ) : (
        <div className="space-y-4 rounded-lg border p-4">
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Plan</legend>
            <div className="flex flex-wrap gap-2">
              {outputs.scenarios.map((s: Scenario) => (
                <label key={s.id} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${scenario === s.id ? 'border-primary bg-accent' : ''}`}>
                  <input type="radio" name="plan" checked={scenario === s.id} onChange={() => setScenario(s.id)} /> Plan {s.id} · {s.name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Outcome</legend>
            <div className="flex flex-wrap gap-2">
              {[['approved', 'Approve'], ['needs_changes', 'Needs changes'], ['rejected', 'Reject']].map(([v, l]) => (
                <label key={v} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${outcome === v ? 'border-primary bg-accent' : ''}`}>
                  <input type="radio" name="outcome" checked={outcome === v} onChange={() => setOutcome(v)} /> {l}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Decision notes</Label>
            <Textarea id="notes" rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why this plan? What did you agree with the client?" />
          </div>
          {outcome === 'approved' && (
            <div className="space-y-3 rounded-md border bg-muted/30 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={createCr} onChange={(e) => setCreateCr(e.target.checked)} /> Create a Jira change request for this decision
              </label>
              {createCr && (
                <>
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1.5 md:col-span-2">
                      <Label htmlFor="cr-summary">Summary</Label>
                      <Input id="cr-summary" maxLength={250} value={summary} onChange={(e) => setSummary(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cr-type">Issue type</Label>
                      <select id="cr-type" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={issueTypeId} onChange={(e) => setIssueTypeId(e.target.value)}>
                        {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-sm">Link to affected issues ("relates to")</div>
                    {affected.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No affected issues were found.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {affected.map((k) => (
                          <label key={k} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                            <input type="checkbox" checked={links.includes(k)} onChange={() => setLinks((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))} /> {k}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
          {error && <ErrorBox error={error} />}
          {!confirming ? (
            <Button onClick={() => setConfirming(true)} disabled={busy || (wantsCr && (!summary.trim() || summary.trim().length < 3 || !issueTypeId))}>
              <Gavel /> Review and record decision
            </Button>
          ) : (
            <div className="rounded-md border border-caution/50 bg-caution-soft p-3 text-sm">
              <p className="font-medium">Confirm: Plan {scenario}, {outcome.replace('_', ' ')}.</p>
              <p className="mt-1">{wantsCr ? `This will create one Jira ${types.find((t) => t.id === issueTypeId)?.name ?? 'issue'} "${summary.trim()}" and link ${links.length} issue(s). Repeating the request will not create a duplicate.` : 'No Jira issue will be created.'}</p>
              <div className="mt-2 flex gap-2">
                <Button onClick={submit} disabled={busy}>{busy ? 'Recording…' : 'Confirm decision'}</Button>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
              </div>
            </div>
          )}
          {work.loading && !work.data && <Loading rows={1} />}
        </div>
      )}
    </Section>
  );
}
