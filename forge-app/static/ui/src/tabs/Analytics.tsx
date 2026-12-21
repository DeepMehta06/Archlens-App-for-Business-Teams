import { AlertTriangle, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { TeamAnalytics } from '../../../../src/remote/clients';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, ErrorBox, Loading, Section } from '@/components/common';
import { Cell, CompetencyBar } from '@/components/skills';
import { api } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { categoryLabel } from '@/lib/format';
import { useAsync } from '@/lib/hooks';

const BAND_COLOR: Record<string, string> = { Expert: '#1f845a', Advanced: '#4c9a6a', Intermediate: '#a5600a', Basic: '#d9822b', Novice: '#c9372c' };

export function Analytics() {
  const { setIntent, goTab } = useApp();
  const data = useAsync(() => api<TeamAnalytics>('teamAnalytics'), []);
  if (data.loading && !data.data) return <Loading rows={4} />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  const a = data.data!;

  if (a.members.length === 0) {
    return <Empty title="No team yet">Pick the delivery team on the Team Capabilities tab to see their combined skills.</Empty>;
  }

  return (
    <div className="analytics-page">
      <p className="analytics-intro mb-4 text-sm text-muted-foreground">
        Built only from recorded assessments and manager ratings ({a.evidence_points} data point{a.evidence_points === 1 ? '' : 's'}). Proficient means {a.gap_threshold}+ out of 100, AdiVirtus' gap threshold. A skill nobody has evidence for is not listed, and nobody is scored as zero for it.
      </p>

      {a.without_evidence.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-caution/40 bg-caution-soft p-3 text-sm text-caution">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>No evidence yet for: {a.without_evidence.join(', ')}. Send them an assessment or add a manager rating.</span>
        </div>
      )}

      {a.heatmap.length === 0 ? (
        <Empty title="No skill evidence recorded yet">Add manager ratings on the Team Capabilities tab or send assessments from the Assessments tab.</Empty>
      ) : (
        <>
          <div className="analytics-grid mb-6 grid gap-4 lg:grid-cols-2">
            <div className="analytics-panel rounded-lg border p-4">
              <div className="mb-1 text-sm font-semibold">Competency distribution</div>
              <p className="mb-2 text-xs text-muted-foreground">How many recorded skill ratings fall in each AdiVirtus level.</p>
              <div className="h-56" role="img" aria-label="Bar chart of skill ratings by competency level">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={a.distribution}>
                    <CartesianGrid stroke="rgba(91,77,153,.13)" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="level" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#747b9b' }} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#747b9b' }} />
                    <ChartTooltip cursor={{ fill: 'rgba(91,77,246,.05)' }} contentStyle={{ border: '1px solid rgba(80,72,135,.12)', borderRadius: 12, boxShadow: '0 12px 30px rgba(45,43,90,.12)', background: 'rgba(255,255,255,.94)' }} />
                    <Bar dataKey="count" name="Ratings" radius={[8, 8, 3, 3]} fill="#5847eb" shape={(props: any) => <rect {...props} fill={BAND_COLOR[props.payload.level] ?? '#5847eb'} rx={8} />} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="analytics-panel rounded-lg border p-4">
              <div className="mb-1 text-sm font-semibold">By skill category</div>
              <p className="mb-2 text-xs text-muted-foreground">Average of the best score the team holds in each skill.</p>
              <div className="space-y-3">
                {a.categories.map((c) => (
                  <div key={c.category}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{categoryLabel[c.category] ?? c.category} <span className="text-xs text-muted-foreground">({c.skills} skills)</span></span>
                      <span className="font-medium">{c.average_best}{c.below_threshold > 0 && <span className="ml-2 text-xs font-normal text-danger">{c.below_threshold} below {a.gap_threshold}</span>}</span>
                    </div>
                    <CompetencyBar value={c.average_best} required={a.gap_threshold} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Section title="Critical gaps" hint="Skills nobody on the team is proficient in, and skills only one person covers (if they are away, the team has no cover).">
            {a.critical_gaps.length === 0 ? (
              <Empty title="No critical gaps">Every assessed skill has at least two proficient people.</Empty>
            ) : (
              <ul className="space-y-2">
                {a.critical_gaps.map((c, i) => (
                  <li key={i} className="critical-gap-row flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
                    <Badge variant={c.kind === 'team_gap' ? 'danger' : 'caution'}>{c.kind === 'team_gap' ? 'Team gap' : 'Single point of failure'}</Badge>
                    <span className="font-medium">{c.skill}</span>
                    <span className="text-xs text-muted-foreground">{categoryLabel[c.category] ?? c.category}</span>
                    <span className="text-muted-foreground">{c.detail}</span>
                    <Button
                      size="xs"
                      variant="outline"
                      className="ml-auto"
                      onClick={() => {
                        setIntent({ type: 'path', skill: c.skill, category: c.category === 'uncategorised' ? undefined : c.category, current: c.best, target: Math.max(a.gap_threshold + 5, c.best + 5), context: c.detail });
                        goTab('learning');
                      }}
                    >
                      Plan training
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Skill heatmap" hint="Rows are skills, columns are people. A dash means no evidence, which is unknown, not zero.">
            <div className="heatmap-shell overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Skill</th>
                    {a.members.map((m) => <th key={m.account_id} className="px-3 py-2 text-center">{m.display_name.split(' ')[0]}</th>)}
                    <th className="px-3 py-2 text-center">Best</th>
                    <th className="px-3 py-2 text-center">Proficient</th>
                  </tr>
                </thead>
                <tbody>
                  {a.heatmap.map((r) => (
                    <tr key={r.skill_key} className="border-t">
                      <td className="px-3 py-1.5 font-medium">{r.name}<div className="text-xs font-normal text-muted-foreground">{categoryLabel[r.category] ?? r.category}</div></td>
                      {a.members.map((m) => <td key={m.account_id} className="px-3 py-1.5 text-center"><Cell value={r.cells[m.account_id] ?? null} /></td>)}
                      <td className="px-3 py-1.5 text-center font-medium">{r.best}</td>
                      <td className="px-3 py-1.5 text-center">{r.proficient_members.length}/{a.members.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}

      <Section title="People">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {a.members.map((m) => (
            <div key={m.account_id} className="person-card rounded-lg border p-3">
              <div className="flex items-center gap-2 font-medium"><Users className="size-4 text-muted-foreground" />{m.display_name}</div>
              <div className="mt-2 text-sm text-muted-foreground">
                {m.evidence_points === 0 ? 'No evidence yet' : `${m.evidence_points} skill${m.evidence_points === 1 ? '' : 's'} rated · average ${m.average_competency}`}
              </div>
              {m.strongest && <div className="mt-1 text-xs">Strongest: {m.strongest[0]} ({m.strongest[1]})</div>}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
