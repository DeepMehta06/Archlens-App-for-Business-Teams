import { assessmentDocument } from '../../../../src/domain/documents';
import { DocumentActions } from '@/components/documents';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Play, XCircle } from 'lucide-react';
import type { Assessment } from '../../../../src/remote/clients';
import { CHART, HBars, Panel, SplitBar } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Loading, Section, Stat, Stats } from '@/components/common';
import { CompetencyBar } from '@/components/skills';
import { api, newRequestId } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { levelFor, when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

type Listing = { me: string; assessments: Assessment[] };

export function Assessments() {
  const { intent, setIntent } = useApp();
  const list = useAsync(() => api<Listing>('assessments'), []);
  const team = useAsync(() => api('team'), []);
  const [takingId, setTakingId] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);

  const generating = list.data?.assessments.some((a) => a.status === 'generating');
  useEffect(() => {
    if (!generating) return;
    const timer = setTimeout(() => void list.reload(), 2000);
    return () => clearTimeout(timer);
  }, [generating, list.data]);

  const names = useMemo(() => new Map<string, string>((team.data?.jiraUsers ?? []).map((u: any) => [u.accountId, u.displayName])), [team.data]);

  if (takingId) {
    return <Player id={takingId} onClose={() => { setTakingId(null); void list.reload(); }} onFinished={(id) => { setTakingId(null); setResultId(id); void list.reload(); }} />;
  }

  const me = list.data?.me;
  const items = list.data?.assessments ?? [];
  const result = items.find((a) => a.id === resultId) ?? null;

  return (
    <div>
      <RequestForm
        team={team.data}
        intent={intent?.type === 'assess' ? intent : null}
        onConsumed={() => setIntent(null)}
        onCreated={() => void list.reload()}
      />

      <AssessmentSummary items={items} />

      {result && <ResultCard assessment={result} mine={result.account_id === me} name={names.get(result.account_id) ?? result.account_id} onClose={() => setResultId(null)} />}

      <Section title="Assessments" hint="Questions are written for the skill and level the change needs. Each person takes their own; answers are scored on the server and the result becomes skill evidence.">
        {list.loading && !list.data ? (
          <Loading rows={2} />
        ) : list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : items.length === 0 ? (
          <Empty title="No assessments yet">Request one above, or use "Assess this skill" on a gap in the dashboard.</Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Person</th>
                  <th className="px-3 py-2">Skills</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Result</th>
                  <th className="px-3 py-2">Requested</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{names.get(a.account_id) ?? a.account_id}{a.account_id === me && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</td>
                    <td className="px-3 py-2">{a.skills.map((s) => s.skill_name).join(', ')}</td>
                    <td className="px-3 py-2">
                      <Badge variant={a.status === 'submitted' ? 'verified' : a.status === 'failed' ? 'danger' : a.status === 'ready' ? 'info' : 'outline'}>
                        {a.status === 'generating' ? 'writing questions…' : a.status === 'ready' ? 'waiting for answers' : a.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{a.result ? a.result.skills.map((s) => `${s.skill_name} ${s.competency}`).join(', ') : '—'}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{when(a.created_at)}</td>
                    <td className="px-3 py-2 text-right">
                      {a.status === 'ready' && a.account_id === me && <Button size="sm" onClick={() => setTakingId(a.id)}><Play /> Take it</Button>}
                      {a.status === 'ready' && a.account_id !== me && <span className="text-xs text-muted-foreground">only {names.get(a.account_id)?.split(' ')[0] ?? 'they'} can take it</span>}
                      {a.status === 'submitted' && <Button size="sm" variant="outline" onClick={() => setResultId(a.id)}>View result</Button>}
                      {a.status === 'failed' && <span className="text-xs text-danger" title={a.error_message ?? ''}>generation failed</span>}
                    </td>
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

function RequestForm({ team, intent, onConsumed, onCreated }: { team: any; intent: { skills: Array<{ name: string; requiredLevel: number }>; context: string } | null; onConsumed: () => void; onCreated: () => void }) {
  const { view } = useApp();
  const [accountId, setAccountId] = useState('');
  const [skills, setSkills] = useState<Array<{ name: string; requiredLevel?: number }>>([]);
  const [custom, setCustom] = useState('');
  const [context, setContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [requestId, setRequestId] = useState(() => newRequestId('asm'));
  const taxonomy = useAsync(() => api<any[]>('taxonomy').catch(() => []), []);

  useEffect(() => {
    if (!intent) return;
    setSkills((cur) => [...cur, ...intent.skills.filter((s) => !cur.some((c) => c.name === s.name)).map((s) => ({ name: s.name, requiredLevel: s.requiredLevel }))].slice(0, 5));
    setContext(intent.context);
    onConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  const teamUsers: any[] = (team?.jiraUsers ?? []).filter((u: any) => team.teamAccountIds.includes(u.accountId));
  useEffect(() => {
    if (!accountId && teamUsers.length) setAccountId(teamUsers[0].accountId);
  }, [teamUsers.length, accountId]);

  const suggested = (view?.capability?.coverage.skills ?? []).filter((s) => s.status !== 'covered');
  const names = [...new Set((taxonomy.data ?? []).map((t: any) => t.name))].sort();
  const toggle = (name: string, requiredLevel?: number) => setSkills((cur) => (cur.some((c) => c.name === name) ? cur.filter((c) => c.name !== name) : cur.length < 5 ? [...cur, { name, requiredLevel }] : cur));

  async function send() {
    setBusy(true);
    setError('');
    setSent('');
    try {
      await api('requestAssessment', {
        accountId,
        skills: skills.map((s) => ({ skillName: s.name, ...(s.requiredLevel !== undefined ? { requiredLevel: s.requiredLevel } : {}) })),
        context: context.trim() || undefined,
        title: `Assessment: ${skills.map((s) => s.name).join(', ')}`.slice(0, 300),
        requestId,
      });
      setSent('Assessment requested. Questions are being written; the person can take it from this tab in a moment.');
      setSkills([]);
      setContext('');
      setRequestId(newRequestId('asm'));
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (team && team.teamAccountIds.length === 0) {
    return <Section title="Request an assessment"><Empty title="Pick the delivery team first">Choose team members on the Team Capabilities tab.</Empty></Section>;
  }

  return (
    <Section title="Request an assessment" hint="Test someone on up to five skills with a short quiz. The result becomes evidence next to manager ratings.">
      <div className="space-y-3 rounded-lg border p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="asm-member">Person</Label>
            <select id="asm-member" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {teamUsers.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}
            </select>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="asm-skill">Add a skill</Label>
            <div className="flex gap-2">
              <Input id="asm-skill" list="asm-taxonomy" value={custom} maxLength={200} onChange={(e) => setCustom(e.target.value)} placeholder="Start typing, e.g. Payment Systems" />
              <datalist id="asm-taxonomy">{names.map((n) => <option key={n as string} value={n as string} />)}</datalist>
              <Button variant="outline" disabled={!custom.trim() || skills.length >= 5} onClick={() => { toggle(custom.trim()); setCustom(''); }}>Add</Button>
            </div>
          </div>
        </div>
        {suggested.length > 0 && (
          <div>
            <div className="mb-1 text-xs text-muted-foreground">Gaps in the selected analysis</div>
            <div className="flex flex-wrap gap-1.5">
              {suggested.map((s) => (
                <button key={s.skill_key} onClick={() => toggle(s.name, s.required_level)} className={`rounded-full border px-2.5 py-0.5 text-xs ${skills.some((c) => c.name === s.name) ? 'border-primary bg-accent' : 'hover:bg-accent'}`}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5" aria-live="polite">
          {skills.length === 0 && <span className="text-sm text-muted-foreground">No skills chosen yet.</span>}
          {skills.map((s) => (
            <Badge key={s.name} variant="info" className="gap-1">
              {s.name}{s.requiredLevel !== undefined && ` (needs ${s.requiredLevel})`}
              <button aria-label={`Remove ${s.name}`} onClick={() => toggle(s.name)}><XCircle /></button>
            </Badge>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="asm-context">Why it matters (shapes the questions)</Label>
          <Textarea id="asm-context" rows={2} maxLength={2000} value={context} onChange={(e) => setContext(e.target.value)} placeholder="e.g. We need to add card payments and refunds to the booking flow." />
        </div>
        {error && <ErrorBox error={error} />}
        {sent && <p className="text-sm text-verified">{sent}</p>}
        <Button onClick={send} disabled={busy || !accountId || skills.length === 0}>
          <ClipboardCheck /> {busy ? 'Requesting…' : 'Send assessment'}
        </Button>
      </div>
    </Section>
  );
}

function Player({ id, onClose, onFinished }: { id: string; onClose: () => void; onFinished: (id: string) => void }) {
  const loaded = useAsync(() => api<Assessment>('getAssessment', { assessmentId: id }), [id]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loaded.loading && !loaded.data) return <Loading rows={3} />;
  if (loaded.error) return <ErrorBox error={loaded.error} onRetry={loaded.reload} />;
  const a = loaded.data!;
  const questions = a.questions ?? [];
  if (!questions.length) {
    return (
      <div>
        <ErrorBox error={a.status === 'submitted' ? 'This assessment has already been submitted.' : 'The questions are not available to you for this assessment.'} />
        <Button className="mt-3" variant="outline" onClick={onClose}>Back</Button>
      </div>
    );
  }
  const q = questions[index];
  const answered = Object.keys(answers).length;
  const last = index === questions.length - 1;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await api('submitAssessment', { assessmentId: id, answers });
      onFinished(id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between text-sm">
        <span className="font-medium">{a.title || 'Assessment'}</span>
        <Button size="xs" variant="ghost" onClick={onClose}>Leave (answers are not saved)</Button>
      </div>
      <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
        <span>Question {index + 1} of {questions.length}</span>
        <span>{answered} answered</span>
      </div>
      <div className="mb-4 h-1.5 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answered}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(answered / questions.length) * 100}%` }} />
      </div>
      <div className="rounded-lg border p-5">
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Badge variant="outline">{q.skill_name}</Badge>
          <Badge variant="outline">{q.difficulty}</Badge>
          {q.type === 'scenario' && <Badge variant="info">scenario</Badge>}
        </div>
        <p className="text-base font-medium">{q.question}</p>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Answer options</legend>
          {q.options.map((option, i) => (
            <label key={i} className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent ${answers[q.id] === i ? 'border-primary bg-accent' : ''}`}>
              <input type="radio" name={q.id} className="mt-0.5" checked={answers[q.id] === i} onChange={() => setAnswers((cur) => ({ ...cur, [q.id]: i }))} />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
      </div>
      {error && <div className="mt-3"><ErrorBox error={error} /></div>}
      <div className="mt-4 flex items-center justify-between">
        <Button variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</Button>
        {last ? (
          <Button onClick={submit} disabled={busy || answered < questions.length}>{busy ? 'Scoring…' : answered < questions.length ? `Answer all (${questions.length - answered} left)` : 'Submit answers'}</Button>
        ) : (
          <Button onClick={() => setIndex(index + 1)}>Next</Button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-1" aria-label="Jump to question">
        {questions.map((item, i) => (
          <button key={item.id} aria-label={`Question ${i + 1}${answers[item.id] !== undefined ? ' answered' : ''}`} onClick={() => setIndex(i)} className={`size-7 rounded text-xs ${i === index ? 'bg-primary text-primary-foreground' : answers[item.id] !== undefined ? 'bg-verified-soft text-verified' : 'bg-muted'}`}>{i + 1}</button>
        ))}
      </div>
    </div>
  );
}

function ResultCard({ assessment: a, mine, name, onClose }: { assessment: Assessment; mine: boolean; name: string; onClose: () => void }) {
  const { project } = useApp();
  if (!a.result) return null;
  return (
    <Section
      title={`Result: ${name}`}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {project && <DocumentActions getDoc={() => assessmentDocument({ project, generatedAt: new Date().toISOString(), assessment: a, person: name })} />}
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
      }
    >
      <div className="space-y-3 rounded-lg border p-4">
        {a.result.skills.map((s) => (
          <div key={s.skill_key}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{s.skill_name}</span>
              <span className="text-sm"><strong>{s.competency}</strong> / 100 · {levelFor(s.competency)} · {s.correct}/{s.questions} correct (difficulty-weighted)</span>
            </div>
            <div className="mt-1"><CompetencyBar value={s.competency} required={s.required_level ?? undefined} /></div>
            {s.confidence === 'low' && <p className="mt-1 text-xs text-caution">Few questions: treat this as a rough signal.</p>}
            {s.missed_concepts.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Concepts to revisit: {s.missed_concepts.join('; ')}</p>}
          </div>
        ))}
        <p className="text-xs text-muted-foreground">Recorded as assessment evidence. It is combined with any manager rating using ArchLens' own scoring rule.</p>
        {mine && (
          <details>
            <summary className="cursor-pointer text-sm font-medium">Review your answers</summary>
            <div className="mt-2 space-y-3">
              {a.result.review.map((r) => (
                <div key={r.question_id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start gap-2">
                    {r.correct ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-verified" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
                    <div>
                      <div className="font-medium">{r.question}</div>
                      <div className="mt-1 text-muted-foreground">Your answer: {r.options[r.chosen_index]}</div>
                      {!r.correct && <div className="text-muted-foreground">Correct: {r.options[r.correct_index]}</div>}
                      {r.explanation && <div className="mt-1">{r.explanation}</div>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </Section>
  );
}


const STATUS: Array<[string, string, string]> = [['submitted', 'Submitted', CHART.eucalyptus], ['ready', 'Waiting to be taken', CHART.amber], ['generating', 'Being written', CHART.sage], ['failed', 'Failed', CHART.critical]];
const LEVELS = ['Novice', 'Basic', 'Intermediate', 'Advanced', 'Expert'];

function AssessmentSummary({ items }: { items: Assessment[] }) {
  if (items.length === 0) return null;
  const done = items.filter((a) => a.status === 'submitted');
  const results: any[] = done.flatMap((a) => (a.result as any)?.skills ?? []);
  const skills = [...new Set(items.flatMap((a) => a.skills.map((k) => k.skill_name)))].sort();
  const tested = (name: string) => done.filter((a) => a.skills.some((k) => k.skill_name === name)).length;
  const asked = (name: string) => items.filter((a) => a.skills.some((k) => k.skill_name === name)).length;

  return (
    <div>
      <Stats>
        <Stat label="Completion" value={`${Math.round((done.length / items.length) * 100)}%`} note={`${done.length} of ${items.length} submitted`} />
        <Stat label="Pending" tone={items.some((a) => a.status === 'ready') ? 'warning' : 'neutral'} value={items.filter((a) => a.status === 'ready').length} note="Waiting to be taken" />
        <Stat label="Skills covered" value={`${skills.filter((k) => tested(k) > 0).length} / ${skills.length}`} note="With a submitted result" />
      </Stats>
      <div className="grid-3">
        <Panel title="Status">
          <SplitBar parts={STATUS.map(([id, label, color]) => ({ id, label, color, value: items.filter((a) => a.status === id).length }))} />
        </Panel>
        <Panel title="Coverage by skill" hint="Submitted out of requested.">
          <HBars max={1} format={(v) => `${Math.round(v * 100)}%`} data={skills.slice(0, 8).map((k) => ({ id: k, label: k, value: tested(k) / asked(k), note: `${tested(k)} of ${asked(k)}` }))} />
        </Panel>
        <Panel title="Levels achieved" hint="Submitted results by level.">
          {results.length === 0 ? <p className="text-[13px] text-muted-foreground">No results yet.</p> : (
            <HBars data={LEVELS.map((level) => ({ id: level, label: level, value: results.filter((r) => String(r.level).toLowerCase() === level.toLowerCase()).length }))} />
          )}
        </Panel>
      </div>
    </div>
  );
}
