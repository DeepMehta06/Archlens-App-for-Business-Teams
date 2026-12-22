import { historyDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { CHART, HBars, Panel, SplitBar } from '@/components/charts';
import { DataTable } from '@/components/data-table';
import { ACTIVITY_KINDS, Feed, kindOf } from '@/components/feed';
import { useApp } from '@/lib/analysis';
import { awaitingClient } from '../../../../src/domain/followup';
import { DecisionFollowUp } from '@/components/followup';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, ErrorBox, Loading, Section, Stat, Stats } from '@/components/common';
import { api, isLocal } from '@/lib/api';
import { when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

const catVariant = (c: string) => (c === 'done' ? 'verified' : c === 'indeterminate' ? 'info' : 'outline');

function IssueKey({ issueKey }: { issueKey: string }) {
  if (isLocal) return <span className="font-mono-id whitespace-nowrap">{issueKey}</span>;
  return (
    <button type="button" className="font-mono-id inline-flex items-center gap-1 border-0 bg-transparent p-0 whitespace-nowrap text-primary hover:underline" onClick={() => void import('@forge/bridge').then(({ router }) => router.open(`/browse/${issueKey}`))}>
      {issueKey} <ExternalLink className="size-3" />
    </button>
  );
}

export function WorkItems({ affectedKeys }: { affectedKeys: Set<string> }) {
  const { view } = useApp();
  const work = useAsync(() => api('workItems'), []);
  const [status, setStatus] = useState('');
  const [assignee, setAssignee] = useState('');
  const [only, setOnly] = useState<'all' | 'affected' | 'linked'>('all');
  if (work.loading && !work.data) return <Loading />;
  if (work.error) return <ErrorBox error={work.error} onRetry={work.reload} />;
  const issues: any[] = work.data.issues;
  const links: Record<string, string[]> = work.data.requirementLinks;
  const reqByIssue = new Map<string, string[]>();
  for (const [req, keys] of Object.entries(links)) for (const k of keys) reqByIssue.set(k, [...(reqByIssue.get(k) ?? []), req]);

  const riskText = (key: string) => (view?.outputs?.impact.risks ?? []).filter((r) => r.evidence.some((e: string) => e.includes(key))).map((r) => r.title);
  const statuses = [...new Set<string>(issues.map((i) => i.status))].sort();
  const people = [...new Set<string>(issues.map((i) => i.assignee?.displayName ?? 'Unassigned'))].sort();
  const rows = issues.filter((i) => (!status || i.status === status) && (!assignee || (i.assignee?.displayName ?? 'Unassigned') === assignee) && (only === 'all' || (only === 'affected' ? affectedKeys.has(i.key) : reqByIssue.has(i.key))));
  const categories: Array<[string, string, string]> = [['new', 'To do', CHART.grey], ['indeterminate', 'In progress', CHART.amber], ['done', 'Done', CHART.eucalyptus]];

  return (
    <div>
      <Stats>
        <Stat label="Issues" value={issues.length} note={`Read ${when(work.data.fetchedAt)}`} />
        <Stat label="Open" value={issues.filter((i) => i.statusCategory !== 'done').length} />
        <Stat label="Affected by the change" tone={affectedKeys.size ? 'warning' : 'neutral'} value={affectedKeys.size} note={view ? 'Selected analysis' : 'No analysis selected'} onClick={() => setOnly('affected')} />
        <Stat label="Linked to requirements" value={issues.filter((i) => reqByIssue.has(i.key)).length} onClick={() => setOnly('linked')} />
        <Stat label="Unassigned" value={issues.filter((i) => !i.assignee).length} onClick={() => setAssignee('Unassigned')} />
      </Stats>
      <div className="grid-2">
        <Panel title="By status">
          <SplitBar parts={categories.map(([id, label, color]) => ({ id, label, color, value: issues.filter((i) => i.statusCategory === id).length }))} />
        </Panel>
        <Panel title="Open issues by assignee">
          <HBars selected={assignee || null} onSelect={(id) => setAssignee(id ?? '')} data={people.map((name) => ({ id: name, label: name, color: CHART.sage, value: issues.filter((i) => i.statusCategory !== 'done' && (i.assignee?.displayName ?? 'Unassigned') === name).length }))} />
        </Panel>
      </div>
      <Section title="Issues" hint="Highlighted rows are touched by the selected analysis." actions={<Button size="sm" variant="outline" onClick={work.reload}>Refresh</Button>}>
        {issues.length === 0 ? (
          <Empty title="No issues in this project" />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(i) => i.key}
            search={(i) => `${i.key} ${i.summary}`}
            searchLabel="Search issues"
            pageSize={15}
            rowClass={(i) => (affectedKeys.has(i.key) ? 'bg-caution-soft/60' : undefined)}
            toolbar={
              <>
                <select className="field" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                  <option value="">All statuses</option>
                  {statuses.map((x) => <option key={x}>{x}</option>)}
                </select>
                <select className="field" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Filter by assignee">
                  <option value="">All assignees</option>
                  {people.map((x) => <option key={x}>{x}</option>)}
                </select>
                <div className="segmented" role="group" aria-label="Show">
                  {([['all', 'All'], ['affected', 'Affected'], ['linked', 'Linked']] as const).map(([id, label]) => <button type="button" key={id} aria-pressed={only === id} onClick={() => setOnly(id)}>{label}</button>)}
                </div>
              </>
            }
            columns={[
              { id: 'key', label: 'Key', sort: (i) => Number(i.key.split('-').at(-1)), cell: (i) => <IssueKey issueKey={i.key} /> },
              { id: 'summary', label: 'Summary', sort: (i) => i.summary.toLowerCase(), cell: (i) => <>{i.summary}{affectedKeys.has(i.key) && <Badge variant="caution" className="ml-2">affected</Badge>}<span className="block text-xs text-muted-foreground">{i.issueType}</span></> },
              { id: 'status', label: 'Status', sort: (i) => i.status, cell: (i) => <Badge variant={catVariant(i.statusCategory)}>{i.status}</Badge> },
              { id: 'assignee', label: 'Assignee', sort: (i) => i.assignee?.displayName ?? '', cell: (i) => i.assignee?.displayName ?? 'Unassigned' },
              { id: 'req', label: 'Requirements', sort: (i) => reqByIssue.get(i.key)?.length ?? 0, cell: (i) => reqByIssue.get(i.key)?.length ?? <span className="text-muted-foreground">None linked</span> },
              { id: 'risk', label: 'Risk', cell: (i) => (riskText(i.key).length ? <span className="text-danger">{riskText(i.key).join('; ')}</span> : <span className="text-muted-foreground">None cited</span>) },
              { id: 'deps', label: 'Dependencies', cell: (i) => (i.links.length ? i.links.map((l: any) => `${l.description} ${l.key}`).join('; ') : <span className="text-muted-foreground">None</span>) },
            ]}
          />
        )}
      </Section>
    </div>
  );
}

export function Activity() {
  const { project } = useApp();
  const log = useAsync(() => api('activity', { limit: 100 }), []);
  const decisions = useAsync(() => api('decisions'), []);
  const awaiting = new Set(awaitingClient(decisions.data ?? []).map((d) => d.id));
  const [kind, setKind] = useState<string | null>(null);
  const [days, setDays] = useState(0);
  const entries: any[] = log.data ?? [];
  const inRange = entries.filter((a) => !days || Date.parse(a.at) >= Date.now() - days * 86_400_000);
  const shown = inRange.filter((a) => !kind || kindOf(a.type)?.id === kind);
  return (
    <div>
      <Section
        title="Decisions"
        hint="Every decision with the plan, the assumptions in force and the Jira change request it produced."
        actions={
          project && decisions.data && log.data && (
            <div className="flex flex-wrap justify-end gap-2">
              <DocumentActions
                getDoc={async () => {
                  const team = await api('team');
                  const names = new Map<string, string>(team.jiraUsers.map((u: any) => [u.accountId, u.displayName]));
                  return historyDocument({ project, generatedAt: new Date().toISOString(), decisions: decisions.data, activity: log.data, names });
                }}
              />
            </div>
          )
        }
      >
        {decisions.loading && !decisions.data ? (
          <Loading rows={1} />
        ) : decisions.error ? (
          <ErrorBox error={decisions.error} onRetry={decisions.reload} />
        ) : (decisions.data ?? []).length === 0 ? (
          <Empty title="No decisions recorded yet" />
        ) : (
          <div className="space-y-2">
            {(decisions.data as any[]).map((d) => (
              <div key={d.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={d.outcome === 'approved' ? 'verified' : d.outcome === 'rejected' ? 'danger' : 'caution'}>Plan {d.scenarioId} · {d.outcome.replace('_', ' ')}</Badge>
                  {d.recommendedScenarioId && <span className="text-xs text-muted-foreground">suggested: Plan {d.recommendedScenarioId}</span>}
                  <span className="text-xs text-muted-foreground">{when(d.decidedAt)}</span>
                  {d.jira.issueKey && <Badge variant="info">{d.jira.issueKey}</Badge>}
                  {d.jira.status === 'failed' && <Badge variant="danger">Jira failed</Badge>}
                </div>
                {d.notes && <p className="mt-1">{d.notes}</p>}
                <DecisionFollowUp decision={d} awaiting={awaiting.has(d.id)} onChanged={() => Promise.all([decisions.reload(), log.reload()])} />
                <p className="mt-1 font-mono-id text-xs text-muted-foreground">{d.id} · analysis {d.analysisId} · report {d.reportId ?? '—'}</p>
                {Object.keys(d.assumptions ?? {}).length > 0 && (
                  <details className="mt-1"><summary className="cursor-pointer text-xs">Assumptions used</summary><pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(d.assumptions, null, 2)}</pre></details>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Activity log" hint="The latest 100 events.">
        {log.loading && !log.data ? (
          <Loading />
        ) : log.error ? (
          <ErrorBox error={log.error} onRetry={log.reload} />
        ) : entries.length === 0 ? (
          <Empty title="No activity yet" />
        ) : (
          <>
            <div className="toolbar">
              <div className="segmented" role="group" aria-label="Time range">
                {([[0, 'All time'], [1, 'Last 24 hours'], [7, '7 days'], [30, '30 days']] as const).map(([v, label]) => <button type="button" key={v} aria-pressed={days === v} onClick={() => setDays(v)}>{label}</button>)}
              </div>
              <div className="segmented" role="group" aria-label="Event type">
                <button type="button" aria-pressed={!kind} onClick={() => setKind(null)}>Everything</button>
                {ACTIVITY_KINDS.filter((k) => inRange.some((a) => kindOf(a.type)?.id === k.id)).map((k) => <button type="button" key={k.id} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</button>)}
              </div>
            </div>
            <div className="panel p-4">{shown.length ? <Feed items={shown} /> : <Empty title="No events in this view" />}</div>
          </>
        )}
      </Section>
    </div>
  );
}

export function Settings({ project }: { project: any }) {
  return (
    <div>
      <Section title="Connection">
        <dl className="grid gap-2 rounded-lg border p-4 text-sm sm:grid-cols-2">
          <Item label="Status" value="Connected" />
          <Item label="Jira project" value={`${project.name} (${project.projectKey})`} />
          <Item label="ArchLens project id" value={project.archlensProjectId} mono />
          <Item label="Connected" value={when(project.connectedAt)} />
          <Item label="Connected by" value={project.connectedBy} mono />
          <Item label="Environment" value={isLocal ? 'Local development (mock Jira, fixture models)' : 'Atlassian Forge'} />
          <Item label="Team members" value={String(project.teamAccountIds.length)} />
        </dl>
      </Section>
      <Section title="Data and synchronisation">
        <p className="m-0 text-[13px] text-muted-foreground">Jira issues are read live when a screen opens or you press refresh; there is no background sync. Access follows Jira project permissions. ArchLens sends no notifications of its own.</p>
      </Section>
      <Section title="Scope sources">
        {project.sources.length === 0 ? (
          <Empty title="No sources added" />
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {project.sources.map((s: any) => (
              <li key={s.sourceId} className="flex flex-wrap justify-between gap-2 px-3 py-2"><span>{s.label}</span><span className="text-xs text-muted-foreground">{when(s.addedAt)} · {s.addedBy}</span></li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="How to read the numbers">
        <ul className="space-y-1.5 text-sm">
          <li><Badge variant="verified">Measured</Badge> read directly from Jira, ArchLens.</li>
          <li><Badge variant="info">Calculated</Badge> derived by a documented rule from measured values.</li>
          <li><Badge variant="caution">Assumption</Badge> typed in by a person. ArchLens never estimates effort, cost or capacity.</li>
          <li><Badge variant="outline">Unknown</Badge> there is not enough data. Unknown is not zero.</li>
        </ul>
      </Section>
      <Section title="Safety">
        <p className="text-sm text-muted-foreground">Only people in this Jira project can see this data. Scope is only approved, and Jira is only written to, when a person confirms in this app. The Rovo agent can read and analyse, but it cannot approve scope or change Jira.</p>
      </Section>
    </div>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono-id break-all' : ''}>{value}</dd>
    </div>
  );
}
