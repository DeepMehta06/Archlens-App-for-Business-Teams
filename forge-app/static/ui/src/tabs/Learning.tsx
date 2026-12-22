import { learningDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileText, GraduationCap, Headphones, Video, Wand2 } from 'lucide-react';
import type { LearningPathView } from '../../../../src/remote/clients';
import { Panel } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Empty, ErrorBox, Loading, ProvChip, Section, Spinner, Stat, Stats } from '@/components/common';
import { CompetencyBar } from '@/components/skills';
import { assumed, calculated } from '../../../../src/domain/provenance';
import { api, newRequestId } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { levelFor, when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

type Listing = { me: string; paths: LearningPathView[] };

const NODE_ICON: Record<string, typeof BookOpen> = { article: BookOpen, video: Video, document: FileText, audio: Headphones };

export function Learning() {
  const { intent, setIntent, view } = useApp();
  const list = useAsync(() => api<Listing>('learningPaths'), []);
  const team = useAsync(() => api('team'), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const working = list.data?.paths.some((p) => p.status === 'queued' || p.status === 'processing');
  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => void list.reload(), 2000);
    return () => clearTimeout(timer);
  }, [working, list.data]);

  const names = useMemo(() => new Map<string, string>((team.data?.jiraUsers ?? []).map((u: any) => [u.accountId, u.displayName])), [team.data]);
  const paths = list.data?.paths ?? [];
  const selected = paths.find((p) => p.id === selectedId) ?? null;

  return (
    <div>
      <GapClosure paths={paths} names={names} onOpen={setSelectedId} />
      <CreateForm
        team={team.data}
        intent={intent?.type === 'path' ? intent : null}
        onConsumed={() => setIntent(null)}
        onCreated={(id) => { setSelectedId(id); void list.reload(); }}
      />
      <Section title="Learning paths" hint="Each path is designed with ArchLens' ADDIE method (analyse, design, develop, implement, evaluate) for one person and one skill.">
        {list.loading && !list.data ? (
          <Loading rows={2} />
        ) : list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : paths.length === 0 ? (
          <Empty title="No learning paths yet">Create one above, or use "Close the gap" on a skill in the dashboard.</Empty>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {paths.map((p) => (
              <button key={p.id} onClick={() => setSelectedId(p.id)} className={`rounded-lg border p-3 text-left hover:bg-accent ${p.id === selectedId ? 'border-primary bg-accent' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{p.skill_name}</span>
                  <Badge variant={p.status === 'completed' ? 'verified' : p.status === 'failed' ? 'danger' : 'info'}>{p.status === 'completed' ? `${Math.round(p.progress_percent ?? 0)}%` : p.status}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">{names.get(p.account_id) ?? p.account_id} · {p.current_competency} → {p.target_competency}</div>
              </button>
            ))}
          </div>
        )}
      </Section>
      {selected && <PathDetail path={selected} me={list.data!.me} name={names.get(selected.account_id) ?? selected.account_id} analysisView={view} onChanged={list.reload} />}
    </div>
  );
}

function CreateForm({ team, intent, onConsumed, onCreated }: { team: any; intent: Extract<ReturnType<typeof useApp>['intent'], { type: 'path' }> | null; onConsumed: () => void; onCreated: (id: string) => void }) {
  const [accountId, setAccountId] = useState('');
  const [skill, setSkill] = useState('');
  const [category, setCategory] = useState<string | undefined>();
  const [current, setCurrent] = useState(0);
  const [target, setTarget] = useState(75);
  const [context, setContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState(() => newRequestId('lp'));
  const taxonomy = useAsync(() => api<any[]>('taxonomy').catch(() => []), []);
  const users: any[] = (team?.jiraUsers ?? []).filter((u: any) => team.teamAccountIds.includes(u.accountId));

  useEffect(() => {
    if (!intent || !team) return;
    setSkill(intent.skill);
    setCategory(intent.category);
    setCurrent(intent.current);
    setTarget(Math.max(intent.target, intent.current + 5));
    setContext(intent.context);
    if (intent.accountId && users.some((u) => u.accountId === intent.accountId)) setAccountId(intent.accountId);
    onConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent, team]);
  useEffect(() => {
    if (!accountId && users.length) setAccountId((chosen) => chosen || users[0].accountId);
  }, [users.length, accountId]);

  const names = [...new Set((taxonomy.data ?? []).map((t: any) => t.name))].sort();

  async function create() {
    setBusy(true);
    setError('');
    try {
      const path = await api<LearningPathView>('startLearningPath', {
        accountId,
        skillName: skill.trim(),
        category,
        currentCompetency: current,
        targetCompetency: target,
        context: context.trim() || undefined,
        requestId,
      });
      setRequestId(newRequestId('lp'));
      setSkill('');
      onCreated(path.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (team && team.teamAccountIds.length === 0) {
    return <Section title="Create a learning path"><Empty title="Pick the delivery team first">Choose team members on the Team Capabilities tab.</Empty></Section>;
  }

  return (
    <Section title="Create a learning path" hint="Close a skill gap with a structured plan. Starting level and target are numbers you control.">
      <div className="space-y-3 rounded-lg border p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="lp-member">Person</Label>
            <select id="lp-member" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {users.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lp-skill">Skill</Label>
            <Input id="lp-skill" list="lp-taxonomy" value={skill} maxLength={200} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Financial Regulations" />
            <datalist id="lp-taxonomy">{names.map((n) => <option key={n as string} value={n as string} />)}</datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lp-current">Starting level: {current} ({levelFor(current)})</Label>
            <input id="lp-current" type="range" min={0} max={99} value={current} onChange={(e) => { const v = Number(e.target.value); setCurrent(v); if (target <= v) setTarget(Math.min(100, v + 5)); }} className="w-full" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lp-target">Target level: {target} ({levelFor(target)})</Label>
            <input id="lp-target" type="range" min={1} max={100} value={target} onChange={(e) => setTarget(Math.max(Number(e.target.value), current + 1))} className="w-full" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lp-context">Why this person needs it</Label>
          <Input id="lp-context" value={context} maxLength={2000} onChange={(e) => setContext(e.target.value)} placeholder="Optional context shapes the plan" />
        </div>
        {error && <ErrorBox error={error} />}
        <Button onClick={create} disabled={busy || !skill.trim() || !accountId || target <= current}>
          <Wand2 /> {busy ? 'Designing…' : 'Generate learning path'}
        </Button>
      </div>
    </Section>
  );
}

function PathDetail({ path: p, me, name, analysisView, onChanged }: { path: LearningPathView; me: string; name: string; analysisView: ReturnType<typeof useApp>['view']; onChanged: () => Promise<void> }) {
  const { project, setView, goTab } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState('');
  const mine = p.account_id === me;
  const nodes = p.path?.nodes ?? [];
  const analysis = (p.path?.analysis ?? {}) as Record<string, any>;
  const matching = analysisView?.capability?.coverage.skills.find((s) => s.name.toLowerCase() === p.skill_name.toLowerCase());

  async function toggle(n: number) {
    setBusy(true);
    setError('');
    try {
      const next = p.completed_nodes.includes(n) ? p.completed_nodes.filter((x) => x !== n) : [...p.completed_nodes, n];
      await api('setLearningProgress', { pathId: p.id, completedNodes: next });
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function applyToWhatIf() {
    if (!analysisView || !matching) return;
    setBusy(true);
    setError('');
    try {
      const a = analysisView.analysis.assumptions ?? {};
      const next = await api('updateAssumptions', {
        analysisId: analysisView.analysis.id,
        assumptions: { ...a, skillOverrides: { ...(a.skillOverrides ?? {}), [matching.skill_key]: p.target_competency } },
      });
      setView(next);
      setApplied(`Plans recomputed assuming ${p.skill_name} reaches ${p.target_competency}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (p.status === 'queued' || p.status === 'processing') return <Section title={p.skill_name}><Spinner label="Designing the learning path…" /></Section>;
  if (p.status === 'failed') return <Section title={p.skill_name}><ErrorBox error={p.error_message ?? 'Generation failed. Create the path again.'} /></Section>;

  const projected = p.projected_competency ?? p.current_competency;
  return (
    <Section
      title={`${p.skill_name} · ${name}`}
      hint={`${p.current_competency} → ${p.target_competency} · created ${when(p.created_at)} · ${p.source === 'addie_agent' || p.source === 'addie_prompt' ? "designed with ArchLens' ADDIE method" : p.source === 'fixture' ? 'LOCAL FIXTURE (not model output)' : 'source unknown'}`}
      actions={project && <div className="flex flex-wrap justify-end gap-2"><DocumentActions getDoc={() => learningDocument({ project, generatedAt: new Date().toISOString(), path: p, person: name })} /></div>}
    >
      <div className="mb-4 rounded-lg border p-4">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span>Progress: {Math.round(p.progress_percent ?? 0)}% of steps done</span>
          <span className="flex items-center gap-2">
            Projected level <strong>{projected}</strong> ({levelFor(projected)})
            <ProvChip v={calculated(projected, 'Learning path progress', [p.id], 'A projection from completed steps and each step\'s share of the gap. It is not a measured score. Take an assessment to measure.')} />
          </span>
        </div>
        <CompetencyBar value={projected} required={p.target_competency} />
        {analysisView && matching && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={applyToWhatIf}><GraduationCap /> Use in What-If: assume {p.target_competency}</Button>
            <ProvChip v={assumed(p.target_competency, 'You, via this learning path', [p.id])} />
            {applied && <><span className="text-sm text-verified">{applied}</span><Button size="xs" variant="link" onClick={() => goTab('simulator')}>Open simulator</Button></>}
          </div>
        )}
      </div>

      {Object.keys(analysis).length > 0 && (
        <div className="mb-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border p-3 text-sm">
            <div className="mb-1 font-semibold">Analysis</div>
            <ul className="space-y-0.5 text-muted-foreground">
              {analysis.estimated_total_hours !== undefined && <li>About {analysis.estimated_total_hours} hours in total</li>}
              {analysis.skill_complexity && <li>Complexity: {analysis.skill_complexity}</li>}
              {analysis.learning_difficulty && <li>Difficulty: {analysis.learning_difficulty}</li>}
            </ul>
            {Array.isArray(analysis.key_challenges) && analysis.key_challenges.length > 0 && <p className="mt-2"><strong>Challenges:</strong> {analysis.key_challenges.join('; ')}</p>}
            {Array.isArray(analysis.success_factors) && analysis.success_factors.length > 0 && <p className="mt-1"><strong>Helps:</strong> {analysis.success_factors.join('; ')}</p>}
          </div>
          <div className="rounded-lg border p-3 text-sm">
            <div className="mb-1 font-semibold">Objectives and success criteria</div>
            <ul className="list-disc pl-5 text-muted-foreground">
              {(p.path?.learning_objectives ?? []).map((o, i) => <li key={`o${i}`}>{o}</li>)}
              {(p.path?.success_criteria ?? []).map((o, i) => <li key={`s${i}`}>Done when: {o}</li>)}
            </ul>
          </div>
        </div>
      )}

      {!mine && <p className="mb-2 text-sm text-muted-foreground">Only {name.split(' ')[0]} can tick off steps on their own path.</p>}
      {error && <div className="mb-2"><ErrorBox error={error} /></div>}
      <ol className="m-0 list-none space-y-2 p-0">
        {nodes.map((n) => {
          const Icon = NODE_ICON[n.node_type] ?? BookOpen;
          const done = p.completed_nodes.includes(n.node_number);
          return (
            <li key={n.node_number} className={`rounded-lg border p-3 ${done ? 'bg-verified-soft/40' : ''}`}>
              <div className="flex items-start gap-3">
                <input type="checkbox" className="mt-1" aria-label={`Step ${n.node_number} done`} checked={done} disabled={!mine || busy} onChange={() => toggle(n.node_number)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon className="size-4 text-muted-foreground" />
                    <span className="font-medium">Step {n.node_number}: {n.scope ?? n.node_type}</span>
                    <Badge variant="outline">{n.node_type}</Badge>
                    {n.difficulty_level && <Badge variant="outline">{n.difficulty_level}</Badge>}
                    {n.estimated_duration_minutes !== undefined && <span className="text-xs text-muted-foreground">{n.estimated_duration_minutes} min</span>}
                    {n.gap_reduction_percentage !== undefined && <span className="text-xs text-muted-foreground">closes ~{n.gap_reduction_percentage}% of the gap (model estimate)</span>}
                  </div>
                  {n.description && <p className="mt-1 text-sm text-muted-foreground">{n.description}</p>}
                  {(n.key_concepts ?? []).length > 0 && <p className="mt-1 text-xs">Concepts: {n.key_concepts!.join(', ')}</p>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

/** Where each plan starts, where completed steps project it to, and where it aims. */
function GapClosure({ paths, names, onOpen }: { paths: LearningPathView[]; names: Map<string, string>; onOpen: (id: string) => void }) {
  if (paths.length === 0) return null;
  const ready = paths.filter((p) => p.status === 'completed');
  const finished = ready.filter((p) => (p.progress_percent ?? 0) >= 100);
  return (
    <div>
      <Stats>
        <Stat label="Learning plans" value={paths.length} />
        <Stat label="In progress" value={ready.length - finished.length} />
        <Stat label="All steps done" tone={finished.length ? 'success' : 'neutral'} value={finished.length} note="Reassess to measure" />
        <Stat label="Skills targeted" value={new Set(paths.map((p) => p.skill_name)).size} />
      </Stats>
      {ready.length > 0 && (
        <div className="mb-6">
          <Panel title="Gap closure" hint="Solid: starting level. Light: projected from completed steps, not measured. Line: target.">
            {ready.map((p) => {
              const projected = p.projected_competency ?? p.current_competency;
              return (
                <button type="button" key={p.id} className="bar-row" onClick={() => onOpen(p.id)}>
                  <span className="truncate">{p.skill_name}, {(names.get(p.account_id) ?? p.account_id).split(' ')[0]}</span>
                  <span className="bar-track">
                    <i style={{ width: `${p.current_competency}%`, background: 'var(--chart-1)' }} />
                    <i style={{ width: `${Math.max(0, projected - p.current_competency)}%`, background: 'var(--chart-3)' }} />
                    <span className="bar-mark" style={{ left: `${p.target_competency}%` }} />
                  </span>
                  <span className="tabular text-right font-medium">{projected}/{p.target_competency}</span>
                </button>
              );
            })}
          </Panel>
        </div>
      )}
    </div>
  );
}
