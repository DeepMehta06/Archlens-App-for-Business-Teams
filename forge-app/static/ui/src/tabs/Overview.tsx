import { ArrowRight, CircleDot, FileSearch, Flame, Gavel, Hourglass, Lightbulb, PenLine, ShieldAlert, ShieldCheck } from 'lucide-react';
import { measured } from '../../../../src/domain/provenance';
import type { AnalysisView } from '@/lib/analysis';
import type { TeamAnalytics } from '../../../../src/remote/clients';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CHART, Columns, HBars, Panel, SplitBar } from '@/components/charts';
import { Empty, ErrorBox, Loading, ProvChip, Stat, Stats } from '@/components/common';
import { Feed } from '@/components/feed';
import { ScopeAlerts } from '@/components/scopeFeatures';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { categoryLabel, changeTypeLabel, sourceLabel, waiting, when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

/** What a manager can act on: no tokens, ids or status codes. */
function plainError(message?: string | null): string {
  if (!message) return 'Not available right now.';
  if (/token|invocation/i.test(message)) return "Jira couldn't confirm this request. Reload the page, or ask an admin to reinstall the app.";
  if (/unavailable|could not be reached|HTTP 5|timed out|reach/i.test(message)) return 'The service is not reachable right now.';
  return message;
}

const SEVERITY = ['high', 'medium', 'low'] as const;
const SEVERITY_COLOR = { high: CHART.critical, medium: CHART.warning, low: CHART.grey };
const worst = (risks: Array<{ severity: string }>) => SEVERITY.find((s) => risks.some((r) => r.severity === s)) ?? null;
const priorityBadge = (s: string | null) => (s === 'high' ? 'danger' : s === 'medium' ? 'caution' : 'outline');

export function Overview({ data }: { data: any }) {
  const { goTab, setAnalysisId, refreshOverview } = useApp();
  const latest = data.latestAnalysis;
  const impact = latest?.outputs?.impact;
  const pending: any[] = data.pendingDecisions;
  const scope = data.scope;
  const jira = data.jira;
  const risks: any[] = impact?.risks ?? [];
  const retry = () => void refreshOverview();
  const open = (id: string, tab: string) => {
    setAnalysisId(id);
    goTab(tab);
  };
  const openLatest = (tab: string) => (latest ? open(latest.record.id, tab) : goTab('analysis'));

  const queueIds = pending.slice(0, 5).map((p) => p.id).join(',');
  const queue = useAsync(() => Promise.all(pending.slice(0, 5).map((p) => api<AnalysisView>('getAnalysis', { analysisId: p.id }).catch(() => null))), [queueIds]);
  const baselines = useAsync(() => api<any[]>('baselines'), []);
  const team = useAsync(() => api<TeamAnalytics>('teamAnalytics'), []);

  const changes = impact ? (impact.scope.added.value ?? 0) + (impact.scope.modified.value ?? 0) : null;
  const top = risks.find((r) => r.severity === worst(risks));
  const finding = impact?.changes[0];

  return (
    <div>
      <Stats>
        <Stat label="Pending decisions" icon={Gavel} tone={pending.length ? 'warning' : 'success'} value={pending.length} note={data.runningAnalyses ? `${data.runningAnalyses} analysis running` : pending.length ? 'Waiting on your team' : 'Nothing waiting'} onClick={() => goTab('analysis')} />
        <Stat label="Waiting on client" icon={Hourglass} value={data.awaitingClient.length} note={data.awaitingClient[0] ? `Oldest ${waiting(data.awaitingClient[0].decidedAt)}` : 'All replies recorded'} onClick={() => goTab('activity')} />
        <Stat label="Scope changes" icon={PenLine} empty={changes === null} value={changes ?? 'No analysis'} note={impact ? 'New and modified, latest analysis' : 'Analyse a client message'} onClick={() => openLatest('impact')} />
        <Stat label="Open risks" icon={ShieldAlert} tone={worst(risks) === 'high' ? 'critical' : 'neutral'} empty={!impact} value={impact ? risks.length : 'Unknown'} note={impact ? (worst(risks) ? `Highest: ${worst(risks)}` : 'None found by the rules') : 'Needs an analysis'} onClick={() => openLatest('impact')} />
        <Stat label="Skill gaps" icon={Flame} empty={!impact || impact.skills.gaps.value === null} value={impact?.skills.gaps.value ?? 'Unknown'} note={impact ? <ProvChip v={impact.skills.gaps} /> : 'Needs an analysis'} onClick={() => goTab('team')} />
        <Stat label="Approved scope" icon={ShieldCheck} empty={!scope.available} value={scope.available ? `${scope.approved} / ${scope.total}` : "Can't load"} note={scope.available ? (scope.latestBaseline ? `Baseline v${scope.latestBaseline.version} frozen` : 'No baseline frozen') : plainError(scope.error)} onClick={scope.available ? () => goTab('scope') : retry} />
        <Stat label="Open Jira issues" icon={CircleDot} empty={!jira.available} value={jira.available ? `${jira.open} / ${jira.total}` : "Can't load"} note={jira.available ? <ProvChip v={measured(jira.open, 'Jira search')} /> : plainError(jira.error)} onClick={jira.available ? () => goTab('work') : retry} />
      </Stats>

      <div className="mb-6 grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Decisions queue"
          hint="Analysed requests with no recorded decision."
          actions={<Button size="sm" onClick={() => goTab('analysis')}><FileSearch /> Analyse a change</Button>}
        >
          {pending.length === 0 ? (
            <Empty title="Nothing is waiting on you">Paste the next client request to compare it with the baseline.</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Request</TableHead>
                  <TableHead>Impact</TableHead>
                  <TableHead>Jira items</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead><span className="sr-only">Action</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pending.slice(0, 5).map((p, i) => {
                  const detail = queue.data?.[i]?.outputs?.impact;
                  const kinds = detail ? [...new Set<string>(detail.changes.map((c) => changeTypeLabel[c.type]))] : [];
                  const keys = detail ? [...new Set<string>(detail.changes.flatMap((c) => c.affectedIssues.map((x) => x.key)))] : [];
                  const priority = detail ? worst(detail.risks) : null;
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <span className="font-medium">{p.label ?? 'Change request'}</span>
                        <span className="block text-xs text-muted-foreground">{when(p.createdAt)}, waiting {waiting(p.createdAt)}</span>
                      </TableCell>
                      <TableCell>{detail ? kinds.join(', ') || 'No scope change' : queue.loading ? '…' : 'Unknown'}</TableCell>
                      <TableCell className="font-mono-id">{detail ? keys.join(', ') || 'None' : '…'}</TableCell>
                      <TableCell>{priority ? <Badge variant={priorityBadge(priority)}>{priority}</Badge> : <span className="text-muted-foreground">{detail ? 'No risks' : '…'}</span>}</TableCell>
                      <TableCell><Button size="xs" variant="outline" onClick={() => open(p.id, 'simulator')}>Review <ArrowRight /></Button></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {pending.length > 5 && <p className="mt-2 text-xs text-muted-foreground">{pending.length - 5} more in Change analysis.</p>}
          {data.awaitingClient.length > 0 && (
            <div className="mt-4">
              <h4 className="mb-1 text-[13px] font-semibold">Waiting on the client</h4>
              <ul className="m-0 list-none divide-y p-0">
                {data.awaitingClient.map((w: any) => (
                  <li key={w.decisionId} className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]">
                    <span>{w.label ?? 'Change request'}</span>
                    <Badge variant="caution">Waiting {waiting(w.decidedAt)}</Badge>
                    <Button size="xs" variant="ghost" className="ml-auto" onClick={() => open(w.analysisId, 'simulator')}>Open decision</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <div className="insight p-4">
          <div className="insight-title mb-3"><Lightbulb /> ArchLens intelligence</div>
          {impact && (top || finding) ? (
            <>
              <dl className="m-0">
                <dt>What was detected</dt>
                <dd>{finding ? `${changeTypeLabel[finding.type]}: ${finding.claim}` : top.title}</dd>
                <dt>Why it matters</dt>
                <dd>{top ? `${top.title}. ${top.detail}` : 'The rules found no delivery risk for this change.'}</dd>
                <dt>Evidence</dt>
                <dd>{top?.evidence.length ? top.evidence.map((e: string) => sourceLabel[e] ?? e).join(', ') : finding?.originalDisplayIds.length ? `Baseline ${finding.originalDisplayIds.join(', ')}` : 'No matching approved requirement'}</dd>
                <dt>What you can do</dt>
                <dd>{latest.outputs.recommendation ? `Rule-based suggestion: Plan ${latest.outputs.recommendation.scenarioId}. You decide.` : 'Compare the plans.'}</dd>
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => openLatest('simulator')}>Explore recommendations</Button>
                <Button size="sm" variant="outline" onClick={() => openLatest('analysis')}>See the evidence</Button>
              </div>
            </>
          ) : (
            <p className="m-0 text-[13px] text-muted-foreground">Freeze a baseline and analyse a client request. Findings, their evidence and your options appear here.</p>
          )}
        </div>
      </div>

      <div className="grid-2">
        <Panel title="Scope across baselines" hint="Approved requirements in each frozen version.">
          {baselines.loading && !baselines.data ? (
            <Loading rows={2} />
          ) : baselines.error ? (
            <ErrorBox error={baselines.error} onRetry={baselines.reload} />
          ) : (baselines.data ?? []).length === 0 ? (
            <Empty title="No baseline frozen yet" />
          ) : (
            <Columns label="Requirements per baseline version" data={[...baselines.data!].sort((a, b) => a.version - b.version).map((s) => ({ name: `v${s.version}`, count: s.snapshot_json.items.length }))} series={[{ key: 'count', name: 'Requirements', color: CHART.eucalyptus }]} height={190} />
          )}
        </Panel>
        <Panel title="Risk distribution" hint="Risks in the latest analysis, by severity.">
          {!impact ? (
            <Empty title="No analysis yet" />
          ) : risks.length === 0 ? (
            <Empty title="No risks found by the rules" />
          ) : (
            <SplitBar parts={SEVERITY.map((s) => ({ id: s, label: s, value: risks.filter((r) => r.severity === s).length, color: SEVERITY_COLOR[s] }))} onSelect={() => openLatest('impact')} />
          )}
          {scope.available && scope.total > 0 && (
            <div className="mt-5">
              <h4 className="mb-2 text-[13px] font-semibold">Requirement review</h4>
              <SplitBar
                parts={[
                  { id: 'approved', label: 'Approved', value: scope.approved, color: CHART.eucalyptus },
                  { id: 'review', label: 'Needs review', value: scope.needsReview, color: CHART.amber },
                  { id: 'other', label: 'Other', value: scope.total - scope.approved - scope.needsReview, color: CHART.grey },
                ]}
                onSelect={() => goTab('scope')}
              />
            </div>
          )}
        </Panel>
        <Panel title="Team capability" hint="Average best score by category. The line marks the proficiency level." actions={<Button size="xs" variant="ghost" onClick={() => goTab('analytics')}>View team analytics <ArrowRight /></Button>}>
          {team.loading && !team.data ? (
            <Loading rows={2} />
          ) : team.error ? (
            <ErrorBox error={team.error} onRetry={team.reload} />
          ) : team.data!.categories.length === 0 ? (
            <Empty title="No skill evidence yet">Rate the team or send an assessment.</Empty>
          ) : (
            <HBars max={100} mark={team.data!.gap_threshold} data={team.data!.categories.map((c) => ({ id: c.category, label: categoryLabel[c.category] ?? c.category, value: c.average_best }))} onSelect={() => goTab('analytics')} />
          )}
        </Panel>
        <Panel title="Recent activity" actions={<Button size="xs" variant="ghost" onClick={() => goTab('activity')}>Full history <ArrowRight /></Button>}>
          {data.activity.length === 0 ? <Empty title="Nothing has happened yet" /> : <Feed items={data.activity.slice(0, 6)} />}
        </Panel>
      </div>

      <ScopeAlerts />

      <p className="text-xs text-muted-foreground">
        Figures marked <Badge variant="outline">Measured</Badge> <Badge variant="outline">Calculated</Badge> <Badge variant="outline">Assumption</Badge> <Badge variant="outline">Unknown</Badge> show where they came from when you hover the label.
      </p>
    </div>
  );
}
