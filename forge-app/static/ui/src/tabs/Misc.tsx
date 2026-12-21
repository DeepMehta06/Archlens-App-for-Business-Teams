import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, ErrorBox, Loading, Section } from '@/components/common';
import { api, isLocal } from '@/lib/api';
import { when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

const catVariant = (c: string) => (c === 'done' ? 'verified' : c === 'indeterminate' ? 'info' : 'outline');

export function WorkItems({ affectedKeys }: { affectedKeys: Set<string> }) {
  const work = useAsync(() => api('workItems'), []);
  if (work.loading && !work.data) return <Loading />;
  if (work.error) return <ErrorBox error={work.error} onRetry={work.reload} />;
  const issues: any[] = work.data.issues;
  const links: Record<string, string[]> = work.data.requirementLinks;
  const reqByIssue = new Map<string, string[]>();
  for (const [req, keys] of Object.entries(links)) for (const k of keys) reqByIssue.set(k, [...(reqByIssue.get(k) ?? []), req]);

  return (
    <Section
      title="Jira work items"
      hint={`Latest ${issues.length} issue(s), read ${when(work.data.fetchedAt)}. Highlighted rows are touched by the selected analysis.`}
      actions={<Button size="sm" variant="outline" onClick={work.reload}>Refresh</Button>}
    >
      {issues.length === 0 ? (
        <Empty title="No issues in this project" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Key</th>
                <th className="px-3 py-2">Summary</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Assignee</th>
                <th className="px-3 py-2">Linked requirement</th>
                <th className="px-3 py-2">Dependencies</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((i) => (
                <tr key={i.key} className={`border-t ${affectedKeys.has(i.key) ? 'bg-caution-soft/60' : ''}`}>
                  <td className="px-3 py-2 font-mono-id">{i.key}</td>
                  <td className="px-3 py-2">{i.summary}{affectedKeys.has(i.key) && <Badge variant="caution" className="ml-2">affected</Badge>}</td>
                  <td className="px-3 py-2">{i.issueType}</td>
                  <td className="px-3 py-2"><Badge variant={catVariant(i.statusCategory)}>{i.status}</Badge></td>
                  <td className="px-3 py-2">{i.assignee?.displayName ?? 'Unassigned'}</td>
                  <td className="px-3 py-2 text-xs">{reqByIssue.get(i.key)?.length ? `${reqByIssue.get(i.key)!.length} requirement(s)` : '—'}</td>
                  <td className="px-3 py-2 text-xs">{i.links.length ? i.links.map((l: any) => `${l.description} ${l.key}`).join('; ') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export function Activity() {
  const log = useAsync(() => api('activity', { limit: 100 }), []);
  const decisions = useAsync(() => api('decisions'), []);
  return (
    <div>
      <Section title="Decisions" hint="Every decision with the plan, the assumptions in force and the Jira change request it produced.">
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
                <p className="mt-1 font-mono-id text-xs text-muted-foreground">{d.id} · analysis {d.analysisId} · report {d.reportId ?? '—'}</p>
                {Object.keys(d.assumptions ?? {}).length > 0 && (
                  <details className="mt-1"><summary className="cursor-pointer text-xs">Assumptions used</summary><pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(d.assumptions, null, 2)}</pre></details>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Activity log">
        {log.loading && !log.data ? (
          <Loading />
        ) : log.error ? (
          <ErrorBox error={log.error} onRetry={log.reload} />
        ) : (log.data ?? []).length === 0 ? (
          <Empty title="No activity yet" />
        ) : (
          <ul className="divide-y rounded-lg border">
            {(log.data as any[]).map((a, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>{a.message}</span>
                <span className="text-xs text-muted-foreground">{a.actor} · {when(a.at)}</span>
              </li>
            ))}
          </ul>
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
          <Item label="Jira project" value={`${project.name} (${project.projectKey})`} />
          <Item label="ArchLens project id" value={project.archlensProjectId} mono />
          <Item label="Connected" value={when(project.connectedAt)} />
          <Item label="Connected by" value={project.connectedBy} mono />
          <Item label="Environment" value={isLocal ? 'Local development (mock Jira, fixture models)' : 'Atlassian Forge'} />
          <Item label="Team members" value={String(project.teamAccountIds.length)} />
        </dl>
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
          <li><Badge variant="verified">Measured</Badge> read directly from Jira, ArchLens or AdiVirtus.</li>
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
