import { planDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useState } from 'react';
import { CHART, HBars, Panel, SplitBar, TraceGraph } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Empty, Metric, ProvChip, Section, Stats } from '@/components/common';
import { DataTable } from '@/components/data-table';
import { useApp } from '@/lib/analysis';
import { changeTypeLabel, changeTypeVariant, pct, valueText } from '@/lib/format';
import { StageStrip } from './Analysis';

export const severityVariant = (s: string) => (s === 'high' ? 'danger' : s === 'medium' ? 'caution' : 'outline');

export function RiskList({ risks }: { risks: any[] }) {
  if (risks.length === 0) return <Empty title="No risks found by the rules" />;
  return (
    <ul className="space-y-2">
      {risks.map((r) => (
        <li key={r.id} className="rounded-lg border p-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={severityVariant(r.severity)}>{r.severity}</Badge>
            <span className="font-medium">{r.title}</span>
            <span className="font-mono-id text-xs text-muted-foreground">{r.rule}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{r.detail}</p>
          {r.evidence.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Based on: {r.evidence.join(' · ')}</p>}
        </li>
      ))}
    </ul>
  );
}

export function Impact() {
  const { project, view, analysisId, goTab } = useApp();
  const [severity, setSeverity] = useState<string | null>(null);
  if (!analysisId || !view) return <Empty title="No analysis selected">Open one on the <button className="text-primary underline" onClick={() => goTab('analysis')}>Change Analysis</button> tab.</Empty>;
  const impact = view.outputs?.impact;
  return (
    <div>
      <StageStrip view={view} />
      {!impact ? (
        <Empty title="Impact is not available yet">It is computed once the scope comparison has finished.</Empty>
      ) : (
        <>
          {impact.inputs.capability === 'unavailable' && <p className="mb-3 text-sm text-caution">The capability service failed, so skill figures are unknown. Retry that step above.</p>}
          {impact.inputs.jira === 'unavailable' && <p className="mb-3 text-sm text-caution">Jira work could not be read, so affected issues are unknown.</p>}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-[13px] text-muted-foreground">
              Baseline v{impact.inputs.snapshotVersion ?? '?'} · report {impact.inputs.reportId.slice(0, 8)}. Measured and calculated figures describe this change; effort and time stay Unknown until you enter assumptions.
            </p>
            {project && <div className="flex flex-wrap justify-end gap-2"><DocumentActions getDoc={() => planDocument({ project, generatedAt: new Date().toISOString(), analysis: view.analysis, report: view.report, ...view.outputs! })} /></div>}
          </div>

          <Stats>
            <Metric label="New requirements" v={impact.scope.added} />
            <Metric label="Modified" v={impact.scope.modified} />
            <Metric label="Need clarification" v={impact.scope.ambiguous} />
            <Metric label="Already in scope" v={impact.scope.unchanged} />
            <Metric label="Extra effort (days)" v={impact.delivery.effortDays} />
            <Metric label="Extra time (weeks)" v={impact.delivery.weeks} />
          </Stats>

          <div className="grid-2">
            <Panel title="Risk severity" hint="Click a level to filter the risks below.">
              {impact.risks.length === 0 ? <Empty title="No risks found by the rules" /> : (
                <SplitBar selected={severity} onSelect={setSeverity} parts={(['high', 'medium', 'low'] as const).map((level) => ({ id: level, label: level, value: impact.risks.filter((r) => r.severity === level).length, color: level === 'high' ? CHART.critical : level === 'medium' ? CHART.warning : CHART.grey }))} />
              )}
              <h4 className="mt-4 mb-1 text-[13px] font-semibold">Jira work touched, by change</h4>
              <HBars data={impact.changes.map((c) => ({ id: c.findingId, label: `${c.findingId} ${c.claim}`, value: c.affectedIssues.length, color: CHART.copper, note: c.claim }))} />
            </Panel>
            <Panel title="Revised delivery by plan" hint="Extra weeks for each way of responding, from your assumptions." actions={<Button size="xs" variant="outline" onClick={() => goTab('simulator')}>Edit assumptions</Button>}>
              <HBars format={(v) => `${Math.round(v * 10) / 10} wk`} data={view.outputs!.scenarios.map((p) => ({ id: p.id, label: `Plan ${p.id}: ${p.name}`, value: typeof p.timeline.weeks.value === 'number' ? p.timeline.weeks.value : null, color: p.id === view.outputs!.recommendation.scenarioId ? CHART.eucalyptus : CHART.sage }))} />
              <p className="mt-3 text-xs text-muted-foreground">
                Capacity: {valueText(impact.delivery.capacityDaysPerWeek, ' days a week')}. An estimate from your figures, not a promised date. Plan {view.outputs!.recommendation.scenarioId} (darker) is the rule-based suggestion.
              </p>
            </Panel>
          </div>

          <Section title="Change dependency flow" hint="Which approved requirements each change touches, and which Jira issues sit behind it.">
            <Panel title="Traceability">
              <ImpactGraph changes={impact.changes} />
            </Panel>
          </Section>

          <Section title="Team capability">
            <Stats>
              <Metric label="Skills required" v={impact.skills.required} />
              <Metric label="Covered" v={impact.skills.covered} />
              <Metric label="Gaps" v={impact.skills.gaps} />
              <Metric label="Not assessed" v={impact.skills.unassessed} />
              <Metric label="Coverage ratio" v={impact.skills.coverageRatio} format={() => pct(impact.skills.coverageRatio)} />
            </Stats>
          </Section>

          <Section title="Affected work items" hint="Linked issues are exact; others are matched by wording and labelled so.">
            <Stats>
              <Metric label="Open issues" v={impact.jira.openIssues} />
              <Metric label="Affected issues" v={impact.jira.affectedIssues} />
              <Metric label="Affected, already started" v={impact.jira.inProgressAffected} />
              <Metric label="Blocking links" v={impact.jira.blockingLinks} />
            </Stats>
            <DataTable
              rows={impact.changes.flatMap((c) => c.affectedIssues.map((i) => ({ ...i, change: c })))}
              rowKey={(r) => `${r.change.findingId}-${r.key}`}
              emptyText="No Jira issue is linked or similar by wording."
              columns={[
                { id: 'key', label: 'Issue', sort: (r) => r.key, cell: (r) => <span className="font-mono-id">{r.key}</span> },
                { id: 'summary', label: 'Summary', cell: (r) => r.summary },
                { id: 'status', label: 'Status', sort: (r) => r.status, cell: (r) => <Badge variant="outline">{r.status}</Badge> },
                { id: 'change', label: 'Because of', sort: (r) => r.change.findingId, cell: (r) => <span title={r.change.claim}>{r.change.findingId}</span> },
                { id: 'reason', label: 'How we know', cell: (r) => <span className="flex flex-wrap items-center gap-1.5"><ProvChip v={r.reason} /><span className="text-xs text-muted-foreground">{r.reason.value}</span></span> },
              ]}
            />
          </Section>

          <Section title="Change by change">
            <div className="space-y-2">
              {impact.changes.map((c) => (
                <details key={c.findingId} className="rounded-lg border p-3 text-[13px]">
                  <summary className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-id">{c.findingId}</span>
                    <Badge variant={changeTypeVariant(c.type)}>{changeTypeLabel[c.type]}</Badge>
                    <span className="font-medium">{c.claim}</span>
                  </summary>
                  <p className="mt-2 mb-0 text-muted-foreground">{c.originalDisplayIds.length > 0 ? `Touches baseline ${c.originalDisplayIds.join(', ')}.` : 'No approved requirement covers this.'}</p>
                  {c.requiredSkills.length > 0 && <p className="mt-1 mb-0">Skills: {c.requiredSkills.join(', ')}</p>}
                </details>
              ))}
              {impact.changes.length === 0 && <Empty title="Nothing changed" />}
            </div>
          </Section>

          {impact.dependencies.length > 0 && (
            <Section title="Blocked work and dependencies">
              <ul className="m-0 list-none space-y-1 p-0 text-[13px]">
                {impact.dependencies.map((d, i) => <li key={i} className="rounded-md border px-3 py-2">{d.detail}</li>)}
              </ul>
            </Section>
          )}
          <Section title="Risks" hint="Each risk comes from a fixed rule and cites its evidence.">
            <RiskList risks={severity ? impact.risks.filter((r) => r.severity === severity) : impact.risks} />
          </Section>
        </>
      )}
    </div>
  );
}

function ImpactGraph({ changes }: { changes: any[] }) {
  if (changes.length === 0) return <Empty title="Nothing changed" />;
  const requirements = [...new Set<string>(changes.flatMap((c) => c.originalDisplayIds))];
  const issues = new Map<string, any>(changes.flatMap((c) => c.affectedIssues.map((i: any) => [i.key, i])));
  return (
    <TraceGraph
      columns={[
        { label: 'Approved requirement', nodes: requirements.map((id) => ({ id: `r:${id}`, title: id, detail: 'In the frozen baseline', color: CHART.eucalyptus })) },
        { label: 'Change', nodes: changes.map((c) => ({ id: `c:${c.findingId}`, title: `${c.findingId} ${changeTypeLabel[c.type]}`, detail: c.claim, color: CHART.copper })) },
        { label: 'Jira issue', nodes: [...issues.values()].map((i) => ({ id: `i:${i.key}`, title: `${i.key} · ${i.status}`, detail: i.summary, color: CHART.grey })) },
      ]}
      edges={changes.flatMap((c) => [
        ...c.originalDisplayIds.map((id: string): [string, string] => [`r:${id}`, `c:${c.findingId}`]),
        ...c.affectedIssues.map((i: any): [string, string] => [`c:${c.findingId}`, `i:${i.key}`]),
      ])}
    />
  );
}
