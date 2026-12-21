import { useMemo, useState } from 'react';
import { GraduationCap, ClipboardCheck } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Legend } from 'recharts';
import type { CoverageSkill } from '../../../../src/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, Section } from '@/components/common';
import { Cell, CompetencyBar } from '@/components/skills';
import { useApp } from '@/lib/analysis';
import { categoryLabel, priorityLabel, priorityVariant, skillStatusLabel, skillStatusVariant, sourceLabel } from '@/lib/format';

const PRIORITY_ORDER = ['critical', 'high', 'medium', 'unknown', 'none'];

export function GapDashboard() {
  const { view, setIntent, goTab } = useApp();
  const coverage = view?.capability?.coverage;
  const [filter, setFilter] = useState<'all' | 'gaps' | 'unassessed'>('all');

  const skills = useMemo(() => {
    const all = [...(coverage?.skills ?? [])].sort((a, b) => PRIORITY_ORDER.indexOf(a.priority ?? 'unknown') - PRIORITY_ORDER.indexOf(b.priority ?? 'unknown') || (b.gap ?? 0) - (a.gap ?? 0));
    return filter === 'gaps' ? all.filter((s) => ['gap', 'missing', 'below_target'].includes(s.status)) : filter === 'unassessed' ? all.filter((s) => s.status === 'unassessed') : all;
  }, [coverage, filter]);

  if (!view || !coverage) {
    return (
      <Section title="Skill gap dashboard">
        <Empty title="No capability analysis selected">Open an analysis on the Change Analysis tab. If the change adds no new scope, no skills are needed and this stays empty.</Empty>
      </Section>
    );
  }

  const summary = coverage.summary;
  const members = coverage.members;
  const radarSkills = coverage.skills.slice(0, 10);
  const radar = radarSkills.map((s) => ({ skill: s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name, Required: s.required_level, Best: s.best_competency ?? undefined }));

  function assess(s: CoverageSkill) {
    setIntent({ type: 'assess', skills: [{ name: s.name, requiredLevel: s.required_level }], context: `${s.name} is needed by ${s.required_by.join(', ')} in "${view?.analysis.incomingLabel ?? 'the change request'}".` });
    goTab('assessments');
  }

  function closeGap(s: CoverageSkill) {
    setIntent({
      type: 'path',
      skill: s.name,
      category: s.category,
      current: s.best_competency ?? 0,
      target: s.required_level,
      context: `Needed by ${s.required_by.join(', ')} in "${view?.analysis.incomingLabel ?? 'the change request'}". ${s.root_problems?.[0]?.text ?? ''}`.trim(),
      accountId: s.best_member?.account_id,
    });
    goTab('learning');
  }

  return (
    <Section title="Skill gap dashboard" hint={`For "${view.analysis.incomingLabel ?? 'the selected change'}". Required levels come from AdiVirtus' ideal skill matrix per requirement; actual levels come from assessments and manager ratings.`}>
      <div className="gap-dashboard">
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Required skills" value={summary.required_skills} />
        <Tile label="Covered" value={summary.covered} tone="verified" />
        <Tile label="Below target" value={summary.below_target} tone="caution" />
        <Tile label="Gaps / missing" value={summary.gap + summary.missing} tone="danger" />
        <Tile label="Not assessed" value={summary.unassessed} note="unknown, not zero" />
      </div>

      {coverage.categories && coverage.categories.length > 0 && (
        <div className="mb-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {coverage.categories.map((c) => (
            <div key={c.category} className="gap-category-card rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{categoryLabel[c.category] ?? c.category}</span>
                <span className="text-xs text-muted-foreground">{c.skills} skill{c.skills === 1 ? '' : 's'}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                <Row label="Required (avg)" value={c.average_required}><CompetencyBar value={c.average_required} /></Row>
                <Row label="Team best (avg)" value={c.average_best}><CompetencyBar value={c.average_best} required={c.average_required} /></Row>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                <Badge variant="verified">{c.covered} covered</Badge>
                {c.gaps > 0 && <Badge variant="danger">{c.gaps} gap{c.gaps === 1 ? '' : 's'}</Badge>}
                {c.unassessed > 0 && <Badge variant="outline">{c.unassessed} not assessed</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}

      {radarSkills.length >= 3 && (
        <div className="gap-radar-card mb-4 rounded-lg border p-4">
          <div className="mb-1 text-sm font-semibold">Required level vs best on the team</div>
          <div className="h-72" role="img" aria-label="Radar chart comparing the required level with the best team competency for each skill">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radar} outerRadius="75%">
                <PolarGrid />
                <PolarAngleAxis dataKey="skill" tick={{ fontSize: 11 }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Radar name="Required" dataKey="Required" stroke="#172b4d" fill="#172b4d" fillOpacity={0.12} />
                <Radar name="Best on team" dataKey="Best" stroke="#5847eb" fill="#5847eb" fillOpacity={0.35} connectNulls={false} />
                <Legend />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted-foreground">Skills nobody has been assessed on have no purple point; they are not plotted as zero.</p>
        </div>
      )}

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter skills">
        {([['all', 'All skills'], ['gaps', 'Gaps only'], ['unassessed', 'Not assessed']] as const).map(([id, label]) => (
          <Button key={id} size="sm" variant={filter === id ? 'default' : 'outline'} onClick={() => setFilter(id)}>{label}</Button>
        ))}
      </div>

      <div className="space-y-3">
        {skills.length === 0 && <Empty title="No skills in this filter" />}
        {skills.map((s) => (
          <div key={s.skill_key} className="gap-skill-card rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{s.name}</span>
              <Badge variant="outline">{categoryLabel[s.category] ?? s.category}</Badge>
              <Badge variant={skillStatusVariant(s.status)}>{skillStatusLabel[s.status]}</Badge>
              <Badge variant={priorityVariant(s.priority)} title="Fixed rule: critical = missing or a gap of 50+ points; high = 30+ points or needed by two changes; medium = any other shortfall">
                Priority: {priorityLabel[s.priority ?? 'unknown']}
              </Badge>
              <span className="ml-auto text-xs text-muted-foreground">needed by {s.required_by.join(', ')}</span>
            </div>
            <div className="mt-3 grid items-center gap-2 sm:grid-cols-[8rem_1fr_6rem]">
              <span className="text-xs text-muted-foreground">Best on team</span>
              <CompetencyBar value={s.best_competency} required={s.required_level} />
              <span className="text-sm font-medium">{s.best_competency === null ? 'Unknown' : s.best_competency}<span className="text-muted-foreground"> / {s.required_level}</span></span>
            </div>
            {s.best_member && (
              <p className="mt-1 text-xs text-muted-foreground">
                {s.best_member.display_name} · {s.best_level} · {s.evidence_sources.map((e) => sourceLabel[e] ?? e).join(' + ')}
                {s.gap ? ` · gap of ${s.gap} points` : ''}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {members.map((m) => <span key={m.account_id} className="inline-flex items-center gap-1 text-xs"><span className="text-muted-foreground">{m.display_name.split(' ')[0]}</span><Cell value={m.skills?.[s.skill_key]?.competency ?? null} /></span>)}
            </div>
            {(s.root_problems ?? []).length > 0 && (
              <div className="mt-2 rounded-md bg-danger-soft/50 p-2 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-danger">Root problem (from assessment)</div>
                {s.root_problems!.map((r, i) => <p key={i}><strong>{r.member}:</strong> {r.text}{r.evidence ? <span className="text-muted-foreground"> ({r.evidence})</span> : null}</p>)}
              </div>
            )}
            {s.business_impact && <p className="mt-2 text-sm"><strong>Business impact:</strong> {s.business_impact}</p>}
            {s.descriptions && s.descriptions[0] && <p className="mt-2 text-xs text-muted-foreground">{s.descriptions[0]}</p>}
            {s.status !== 'covered' && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => assess(s)}><ClipboardCheck /> Assess this skill</Button>
                <Button size="sm" variant="outline" onClick={() => closeGap(s)}><GraduationCap /> Close the gap</Button>
                {s.specialist_recommended && <Badge variant="caution">Specialist recommended</Badge>}
              </div>
            )}
          </div>
        ))}
      </div>
      </div>
    </Section>
  );
}

function Tile({ label, value, tone, note }: { label: string; value: number; tone?: 'verified' | 'caution' | 'danger'; note?: string }) {
  const color = tone === 'verified' ? 'text-verified' : tone === 'caution' ? 'text-caution' : tone === 'danger' ? 'text-danger' : '';
  return (
    <div className={`gap-tile gap-tile-${tone ?? 'neutral'} rounded-lg border bg-card p-4`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${color}`}>{value}</div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

function Row({ label, value, children }: { label: string; value: number | null; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      {children}
      <span className="text-right font-medium">{value === null ? '–' : value}</span>
    </div>
  );
}
