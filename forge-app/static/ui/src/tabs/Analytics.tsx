import { teamDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useState } from 'react';
import { AlertTriangle, BookOpenCheck, ClipboardCheck, History, ListChecks, UserCheck, Users } from 'lucide-react';
import { backupPlans, STALE_AFTER_DAYS, type BackupPlan, type StaleEvidence } from '../../../../src/domain/followup';
import type { TeamAnalytics } from '../../../../src/remote/clients';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CHART, Columns, HBars, Panel, SplitBar } from '@/components/charts';
import { Empty, ErrorBox, Loading, Section, Stat, Stats } from '@/components/common';
import { DataTable } from '@/components/data-table';
import { Cell } from '@/components/skills';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { categoryLabel, when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

export function Analytics() {
  const { project, setIntent, goTab } = useApp();
  const data = useAsync(() => api<TeamAnalytics & { stale_evidence: StaleEvidence[] }>('teamAnalytics'), []);
  const assessments = useAsync(() => api<{ assessments: any[] }>('assessments'), []);
  const learning = useAsync(() => api<{ paths: any[] }>('learningPaths'), []);
  const [category, setCategory] = useState<string | null>(null);
  if (data.loading && !data.data) return <Loading rows={4} />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  const a = data.data!;
  const backups = new Map(backupPlans(a).map((b) => [`${b.category}:${b.skill}`, b]));
  const stale = new Map(a.stale_evidence.map((e) => [`${e.accountId}:${e.skillName.toLowerCase()}`, e]));
  const nameOf = new Map(a.members.map((m) => [m.account_id, m.display_name]));

  function train(b: BackupPlan) {
    if (!b.candidate) {
      setIntent({ type: 'assess', skills: [{ name: b.skill, requiredLevel: a.gap_threshold }], context: `Find a backup for ${b.holder.displayName} on ${b.skill}.` });
      goTab('assessments');
      return;
    }
    setIntent({
      type: 'path',
      skill: b.skill,
      category: b.category === 'uncategorised' ? undefined : b.category,
      accountId: b.candidate.accountId,
      current: b.candidate.level,
      target: a.gap_threshold + 5,
      context: `Backup for ${b.holder.displayName}, the only person at ${a.gap_threshold}+ in ${b.skill}.`,
    });
    goTab('learning');
  }

  if (a.members.length === 0) {
    return <Empty title="No team yet">Pick the delivery team on the Team Capabilities tab to see their combined skills.</Empty>;
  }

  const inCategory = <T extends { category: string }>(rows: T[]) => (category ? rows.filter((r) => r.category === category) : rows);
  const heatmap = inCategory(a.heatmap);
  const gaps = inCategory(a.critical_gaps);
  const withEvidence = a.members.filter((m) => m.evidence_points > 0).length;
  const proficient = a.heatmap.filter((r) => r.proficient_members.length > 0).length;
  const tests = assessments.data?.assessments ?? [];
  const submitted = tests.filter((t) => t.status === 'submitted').length;
  const paths = learning.data?.paths ?? [];
  const inProgress = paths.filter((p) => p.status === 'completed' && (p.progress_percent ?? 0) < 100);
  const statuses = [...new Set<string>(tests.map((t) => t.status))];
  const STATUS_COLOR: Record<string, string> = { submitted: CHART.eucalyptus, ready: CHART.amber, generating: CHART.sage, failed: CHART.critical };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <p className="m-0 max-w-3xl text-[13px] text-muted-foreground">
          Built only from recorded assessments and manager ratings ({a.evidence_points} data point{a.evidence_points === 1 ? '' : 's'}). Proficient means {a.gap_threshold}+ out of 100, ArchLens' gap threshold. A skill nobody has evidence for is not listed, and nobody is scored as zero for it.
        </p>
        {project && (
          <div className="flex flex-wrap justify-end gap-2">
            <DocumentActions getDoc={() => teamDocument({ project, generatedAt: new Date().toISOString(), analytics: a, stale: a.stale_evidence })} />
          </div>
        )}
      </div>

      <Stats>
        <Stat label="Team members" icon={Users} value={a.members.length} note="On this project" onClick={() => goTab('team')} />
        <Stat label="With skill evidence" icon={UserCheck} tone={withEvidence < a.members.length ? 'warning' : 'success'} value={`${withEvidence} / ${a.members.length}`} note="Assessed or rated" />
        <Stat label="Skills covered" icon={ListChecks} value={`${proficient} / ${a.heatmap.length}`} note={`Someone at ${a.gap_threshold}+`} />
        <Stat label="Critical gaps" icon={AlertTriangle} tone={a.critical_gaps.length ? 'critical' : 'success'} value={a.critical_gaps.length} note="No one, or one person" />
        <Stat label="Assessments" icon={ClipboardCheck} empty={!assessments.data} value={assessments.data ? `${submitted} / ${tests.length}` : assessments.error ? "Can't load" : '…'} note="Submitted" onClick={() => goTab('assessments')} />
        <Stat label="Learning plans" icon={BookOpenCheck} empty={!learning.data} value={learning.data ? inProgress.length : learning.error ? "Can't load" : '…'} note="In progress" onClick={() => goTab('learning')} />
      </Stats>

      {a.without_evidence.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-caution/30 bg-caution-soft p-3 text-[13px] text-caution">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>No evidence yet for: {a.without_evidence.join(', ')}. Send them an assessment or add a manager rating.</span>
        </div>
      )}
      {a.stale_evidence.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-caution/30 bg-caution-soft p-3 text-[13px] text-caution">
          <History className="mt-0.5 size-4 shrink-0" />
          <span>Not updated in over {STALE_AFTER_DAYS} days: {a.stale_evidence.map((e) => `${nameOf.get(e.accountId) ?? e.accountId}, ${e.skillName}`).join('; ')}. Check these before relying on them.</span>
        </div>
      )}

      {a.heatmap.length === 0 ? (
        <Empty title="No skill evidence recorded yet">Add manager ratings on the Team capabilities tab or send assessments from the Assessments tab.</Empty>
      ) : (
        <>
          {a.categories.length > 1 && (
            <div className="segmented mb-3" role="group" aria-label="Filter by skill category">
              <button type="button" aria-pressed={!category} onClick={() => setCategory(null)}>All categories</button>
              {a.categories.map((c) => <button type="button" key={c.category} aria-pressed={category === c.category} onClick={() => setCategory(c.category)}>{categoryLabel[c.category] ?? c.category}</button>)}
            </div>
          )}

          <div className="grid-2">
            <Panel title="Competency distribution" hint="Recorded ratings in each ArchLens level, all categories.">
              <Columns label="Skill ratings by competency level" data={a.distribution.map((d) => ({ name: d.level, count: d.count }))} series={[{ key: 'count', name: 'Ratings', color: CHART.eucalyptus }]} />
            </Panel>
            <Panel title="Coverage by category" hint="Average of the best score held in each skill. Click to filter the page.">
              <HBars max={100} mark={a.gap_threshold} selected={category} onSelect={setCategory} data={a.categories.map((c) => ({ id: c.category, label: categoryLabel[c.category] ?? c.category, value: c.average_best, note: `${c.skills} skills, ${c.below_threshold} below ${a.gap_threshold}` }))} />
            </Panel>
            <Panel title="Required versus held" hint={`Best score per skill against the ${a.gap_threshold} line.`}>
              <HBars max={100} mark={a.gap_threshold} data={[...heatmap].sort((x, y) => x.best - y.best).slice(0, 10).map((r) => ({ id: r.skill_key, label: r.name, value: r.best, color: r.best >= a.gap_threshold ? CHART.eucalyptus : CHART.amber }))} />
              {heatmap.length > 10 && <p className="mt-2 text-xs text-muted-foreground">The 10 lowest of {heatmap.length}. The heatmap below lists all.</p>}
            </Panel>
            <Panel title="Assessments and learning" hint="Where each assessment and learning plan stands.">
              {assessments.error ? <ErrorBox error={assessments.error} onRetry={assessments.reload} /> : tests.length === 0 ? <p className="text-[13px] text-muted-foreground">No assessments requested yet.</p> : (
                <SplitBar parts={statuses.map((st) => ({ id: st, label: st, value: tests.filter((t) => t.status === st).length, color: STATUS_COLOR[st] ?? CHART.grey }))} onSelect={() => goTab('assessments')} />
              )}
              <h4 className="mt-4 mb-1 text-[13px] font-semibold">Learning progress</h4>
              {learning.error ? <ErrorBox error={learning.error} onRetry={learning.reload} /> : paths.length === 0 ? <p className="text-[13px] text-muted-foreground">No learning plans yet.</p> : (
                <HBars max={100} format={(v) => `${v}%`} data={paths.slice(0, 6).map((p) => ({ id: p.id, label: `${p.skill_name}, ${(nameOf.get(p.account_id) ?? p.account_id).split(' ')[0]}`, value: p.progress_percent }))} onSelect={() => goTab('learning')} />
              )}
            </Panel>
          </div>

          <Section title="Critical gaps" hint="Skills nobody on the team is proficient in, and skills only one person covers (if they are away, the team has no cover).">
            {gaps.length === 0 ? (
              <Empty title="No critical gaps">Every assessed skill here has at least two proficient people.</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Skill</TableHead><TableHead>Gap</TableHead><TableHead>Backup</TableHead><TableHead><span className="sr-only">Action</span></TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {gaps.map((c, i) => {
                    const backup = backups.get(`${c.category}:${c.skill}`);
                    return (
                      <TableRow key={i}>
                        <TableCell><span className="font-medium">{c.skill}</span><span className="block text-xs text-muted-foreground">{categoryLabel[c.category] ?? c.category}</span></TableCell>
                        <TableCell><Badge variant={c.kind === 'team_gap' ? 'danger' : 'caution'}>{c.kind === 'team_gap' ? 'Team gap' : 'Single point of failure'}</Badge><span className="mt-1 block text-muted-foreground">{c.detail}</span></TableCell>
                        <TableCell>
                          {!backup ? 'Train or hire' : backup.candidate
                            ? `Closest backup: ${backup.candidate.displayName}, recorded at ${backup.candidate.level}.`
                            : backup.notAssessed.length ? `No backup known yet. Not assessed: ${backup.notAssessed.join(', ')}.` : 'No one else on the team to back this up.'}
                        </TableCell>
                        <TableCell className="text-right">
                          {backup ? (
                            (backup.candidate || backup.notAssessed.length > 0) && (
                              <Button size="xs" variant="outline" onClick={() => train(backup)}>{backup.candidate ? `Train ${backup.candidate.displayName.split(' ')[0]} as backup` : 'Assess for a backup'}</Button>
                            )
                          ) : (
                            <Button size="xs" variant="outline" onClick={() => { setIntent({ type: 'path', skill: c.skill, category: c.category === 'uncategorised' ? undefined : c.category, current: c.best, target: Math.max(a.gap_threshold + 5, c.best + 5), context: c.detail }); goTab('learning'); }}>Plan training</Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Skill heatmap" hint="Rows are skills, columns are people. A dash means no evidence, which is unknown, not zero.">
            <DataTable
              rows={heatmap}
              rowKey={(r) => r.skill_key}
              search={(r) => r.name}
              searchLabel="Search skills"
              columns={[
                { id: 'skill', label: 'Skill', sort: (r) => r.name.toLowerCase(), cell: (r) => <><span className="font-medium">{r.name}</span><span className="block text-xs text-muted-foreground">{categoryLabel[r.category] ?? r.category}</span></> },
                ...a.members.map((m) => ({
                  id: m.account_id,
                  label: m.display_name.split(' ')[0],
                  className: 'text-center',
                  cell: (r: (typeof heatmap)[number]) => {
                    const old = stale.get(`${m.account_id}:${r.name.toLowerCase()}`);
                    return <><Cell value={r.cells[m.account_id] ?? null} />{old && <History className="ml-1 inline size-3 text-caution" aria-label={`Last updated ${when(old.updatedAt)}`} />}</>;
                  },
                })),
                { id: 'best', label: 'Best', className: 'text-center', sort: (r) => r.best, cell: (r) => <strong>{r.best}</strong> },
                { id: 'proficient', label: 'Proficient', className: 'text-center', sort: (r) => r.proficient_members.length, cell: (r) => `${r.proficient_members.length}/${a.members.length}` },
              ]}
            />
          </Section>
        </>
      )}

      <Section title="Evidence by person" hint="How much is recorded about each person. It is not a ranking: more evidence does not mean better.">
        <DataTable
          rows={[...a.members].sort((x, y) => x.display_name.localeCompare(y.display_name))}
          rowKey={(m) => m.account_id}
          columns={[
            { id: 'name', label: 'Person', cell: (m) => <span className="font-medium">{m.display_name}</span> },
            { id: 'evidence', label: 'Skills rated', cell: (m) => (m.evidence_points === 0 ? 'No evidence yet' : m.evidence_points) },
            { id: 'average', label: 'Average of rated', cell: (m) => m.average_competency ?? 'Unknown' },
            { id: 'strongest', label: 'Strongest', cell: (m) => (m.strongest ? `${m.strongest[0]} (${m.strongest[1]})` : 'Unknown') },
          ]}
        />
      </Section>
    </div>
  );
}
