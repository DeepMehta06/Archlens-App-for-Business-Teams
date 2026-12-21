import { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Empty, ErrorBox, Loading, Section } from '@/components/common';
import { api } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { skillStatusLabel, skillStatusVariant } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

const levelFor = (n: number) => (n >= 80 ? 'Expert' : n >= 60 ? 'Advanced' : n >= 40 ? 'Intermediate' : n >= 20 ? 'Basic' : 'Novice');

export function Team() {
  const { view } = useApp();
  const team = useAsync(() => api('team'), []);
  const taxonomy = useAsync(() => api<any[]>('taxonomy').catch(() => []), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (team.data) setSelected(team.data.teamAccountIds);
  }, [team.data]);

  async function saveTeam() {
    setSaving(true);
    setError('');
    try {
      await api('setTeam', { accountIds: selected });
      await team.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (team.loading && !team.data) return <Loading />;
  if (team.error) return <ErrorBox error={team.error} onRetry={team.reload} />;
  const data = team.data;
  const members: any[] = data.members;
  const dirty = JSON.stringify([...selected].sort()) !== JSON.stringify([...data.teamAccountIds].sort());
  const coverage = view?.capability?.coverage;

  return (
    <div>
      {!data.capabilityServiceAvailable && (
        <div className="mb-4"><ErrorBox error="The capability service (AdiVirtus) could not be reached. You can still pick the team, but ratings cannot be shown or saved until it is back." onRetry={team.reload} /></div>
      )}
      <Section title="Delivery team" hint="Pick who works on this project. Skills are only compared for people listed here.">
        <div className="rounded-lg border p-4">
          {data.jiraUsers.length === 0 ? (
            <Empty title="No assignable users">Jira returned no people who can be assigned issues in this project.</Empty>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.jiraUsers.map((u: any) => (
                <label key={u.accountId} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
                  <input
                    type="checkbox"
                    checked={selected.includes(u.accountId)}
                    onChange={(e) => setSelected((s) => (e.target.checked ? [...s, u.accountId] : s.filter((x) => x !== u.accountId)))}
                  />
                  {u.displayName}
                </label>
              ))}
            </div>
          )}
          {error && <div className="mt-3"><ErrorBox error={error} /></div>}
          <div className="mt-3">
            <Button onClick={saveTeam} disabled={!dirty || saving}>
              <Users /> {saving ? 'Saving…' : 'Save team'}
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Skill ratings" hint="Ratings are what you or AdiVirtus recorded, from 0 to 100. A skill nobody has been rated on is reported as not assessed, never as zero.">
        {data.teamAccountIds.length === 0 ? (
          <Empty title="No team members yet">Save a team above, then rate their skills.</Empty>
        ) : (
          <div className="space-y-3">
            {data.teamAccountIds.map((id: string) => {
              const user = data.jiraUsers.find((u: any) => u.accountId === id);
              const member = members.find((m) => m.account_id === id);
              return <MemberCard key={id} accountId={id} name={user?.displayName ?? member?.display_name ?? id} member={member} taxonomy={taxonomy.data ?? []} disabled={!data.capabilityServiceAvailable} onSaved={team.reload} />;
            })}
          </div>
        )}
      </Section>

      <Section title="Coverage for the selected change" hint={view ? `From analysis "${view.analysis.incomingLabel ?? view.analysis.id}"` : undefined}>
        {!coverage ? (
          <Empty title="No capability analysis selected">Run or open an analysis on the Change Analysis tab. If the change adds no new scope, no skills are needed.</Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Skill</th>
                  <th className="px-3 py-2">Required</th>
                  <th className="px-3 py-2">Best on team</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Needed by</th>
                </tr>
              </thead>
              <tbody>
                {coverage.skills.map((s: any) => (
                  <tr key={s.skill_key} className="border-t">
                    <td className="px-3 py-2 font-medium">{s.name}<div className="text-xs font-normal text-muted-foreground">{s.category}</div></td>
                    <td className="px-3 py-2">{s.required_level}</td>
                    <td className="px-3 py-2">{s.best_competency === null ? 'Unknown' : `${s.best_competency} (${s.best_level}) · ${s.best_member?.display_name ?? ''}`}</td>
                    <td className="px-3 py-2"><Badge variant={skillStatusVariant(s.status)}>{skillStatusLabel[s.status]}</Badge></td>
                    <td className="px-3 py-2 font-mono-id text-xs">{s.required_by.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

function MemberCard({ accountId, name, member, taxonomy, disabled, onSaved }: { accountId: string; name: string; member: any; taxonomy: any[]; disabled: boolean; onSaved: () => void }) {
  const [skill, setSkill] = useState('');
  const [competency, setCompetency] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const names = useMemo(() => [...new Set(taxonomy.map((t) => t.name))].sort(), [taxonomy]);

  async function rate() {
    setBusy(true);
    setError('');
    try {
      await api('rateSkills', { accountId, skills: [{ skillName: skill, competency }] });
      setSkill('');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 font-medium">{name}</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {(member?.skills ?? []).length === 0 && <span className="text-sm text-muted-foreground">No skills rated yet.</span>}
        {(member?.skills ?? []).map((s: any) => (
          <Badge key={s.skill_id} variant="outline" title={`source: ${s.source}`}>{s.skill_name} · {s.competency} ({s.level})</Badge>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label className="text-xs text-muted-foreground" htmlFor={`skill-${accountId}`}>Skill</label>
          <Input id={`skill-${accountId}`} list={`taxonomy-${accountId}`} value={skill} maxLength={200} onChange={(e) => setSkill(e.target.value)} placeholder="Start typing, e.g. Payment Systems" disabled={disabled} />
          <datalist id={`taxonomy-${accountId}`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div className="w-40">
          <label className="text-xs text-muted-foreground" htmlFor={`comp-${accountId}`}>Competency: {competency} ({levelFor(competency)})</label>
          <input id={`comp-${accountId}`} type="range" min={0} max={100} value={competency} onChange={(e) => setCompetency(Number(e.target.value))} className="w-full" disabled={disabled} />
        </div>
        <Button size="sm" onClick={rate} disabled={disabled || busy || !skill.trim()}>Save rating</Button>
      </div>
      {error && <div className="mt-2"><ErrorBox error={error} /></div>}
    </div>
  );
}
