import { Badge } from '@/components/ui/badge';
import { Empty, Metric, ProvChip, Section } from '@/components/common';
import { useApp } from '@/lib/analysis';
import { changeTypeLabel, changeTypeVariant, pct } from '@/lib/format';
import { StageStrip } from './Analysis';

export const severityVariant = (s: string) => (s === 'high' ? 'danger' : s === 'medium' ? 'caution' : 'outline');

export function RiskList({ risks }: { risks: any[] }) {
  if (risks.length === 0) return <Empty title="No risks found by the rules" />;
  return (
    <ul className="space-y-2">
      {risks.map((r) => (
        <li key={r.id} className="rounded-lg border p-3">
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
  const { view, analysisId, goTab } = useApp();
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
          <Section title="Scope change" hint={`Baseline v${impact.inputs.snapshotVersion ?? '?'} · report ${impact.inputs.reportId.slice(0, 8)}`}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="New requirements" v={impact.scope.added} />
              <Metric label="Modified" v={impact.scope.modified} />
              <Metric label="Need clarification" v={impact.scope.ambiguous} />
              <Metric label="Already in scope" v={impact.scope.unchanged} />
            </div>
          </Section>
          <Section title="Team capability">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Skills required" v={impact.skills.required} />
              <Metric label="Covered" v={impact.skills.covered} />
              <Metric label="Gaps" v={impact.skills.gaps} />
              <Metric label="Not assessed" v={impact.skills.unassessed} />
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm"><span className="text-muted-foreground">Coverage ratio</span><strong>{pct(impact.skills.coverageRatio)}</strong><ProvChip v={impact.skills.coverageRatio} /></div>
          </Section>
          <Section title="Jira work">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Open issues" v={impact.jira.openIssues} />
              <Metric label="Affected issues" v={impact.jira.affectedIssues} />
              <Metric label="Affected, already started" v={impact.jira.inProgressAffected} />
              <Metric label="Blocking links" v={impact.jira.blockingLinks} />
            </div>
          </Section>
          <Section title="Delivery" hint="Effort and capacity are never guessed. Enter them as assumptions on the What-If Simulator tab.">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <Metric label="Extra effort (days)" v={impact.delivery.effortDays} />
              <Metric label="Capacity (days / week)" v={impact.delivery.capacityDaysPerWeek} />
              <Metric label="Extra time (weeks)" v={impact.delivery.weeks} />
            </div>
          </Section>
          <Section title="Change by change">
            <div className="space-y-2">
              {impact.changes.map((c) => (
                <div key={c.findingId} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-id text-xs">{c.findingId}</span>
                    <Badge variant={changeTypeVariant(c.type)}>{changeTypeLabel[c.type]}</Badge>
                    <span className="font-medium">{c.claim}</span>
                  </div>
                  {c.originalDisplayIds.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Touches baseline {c.originalDisplayIds.join(', ')}</p>}
                  {c.requiredSkills.length > 0 && <p className="mt-1 text-xs">Skills: {c.requiredSkills.join(', ')}</p>}
                  {c.affectedIssues.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-sm">
                      {c.affectedIssues.map((i) => (
                        <li key={i.key} className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-id">{i.key}</span> {i.summary}
                          <Badge variant="outline">{i.status}</Badge>
                          <ProvChip v={i.reason} />
                          <span className="text-xs text-muted-foreground">{i.reason.value}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">No Jira issue is linked or similar by wording.</p>
                  )}
                </div>
              ))}
              {impact.changes.length === 0 && <Empty title="Nothing changed" />}
            </div>
          </Section>
          {impact.dependencies.length > 0 && (
            <Section title="Dependencies">
              <ul className="space-y-1 text-sm">
                {impact.dependencies.map((d, i) => <li key={i} className="rounded-md border px-3 py-2">{d.detail}</li>)}
              </ul>
            </Section>
          )}
          <Section title="Risks" hint="Each risk comes from a fixed rule and cites its evidence.">
            <RiskList risks={impact.risks} />
          </Section>
        </>
      )}
    </div>
  );
}
