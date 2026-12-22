import { useMemo, useState } from 'react';
import { GraduationCap, ClipboardCheck } from 'lucide-react';
import { CHART, HBars, Panel, SplitBar } from '@/components/charts';
import type { CoverageSkill } from '../../../../src/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, Section, Stat, Stats } from '@/components/common';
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
    <Section title="Skill gap dashboard" hint={`For "${view.analysis.incomingLabel ?? 'the selected change'}". Required levels come from ArchLens' ideal skill matrix per requirement; actual levels come from assessments and manager ratings.`}>
      <div>
      <Stats>
        <Stat label="Required skills" value={summary.required_skills} />
        <Stat label="Covered" tone="success" value={summary.covered} />
        <Stat label="Below target" tone="warning" value={summary.below_target} />
        <Stat label="Gaps or missing" tone="critical" value={summary.gap + summary.missing} />
        <Stat label="Not assessed" value={summary.unassessed} note="Unknown, not zero" />
      </Stats>

      {coverage.categories && coverage.categories.length > 0 && (
        <div className="mb-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {coverage.categories.map((c) => (
            <div key={c.category} className="rounded-lg border p-4">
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

      <div className="grid-2">
        <Panel title="Required versus assessed" hint="The line is the level the change needs; the bar is the best recorded on the team.">
          {coverage.skills.slice(0, 12).map((c) => (
            <div key={c.skill_key} className="bar-row">
              <span className="truncate" title={c.name}>{c.name}</span>
              <CompetencyBar value={c.best_competency} required={c.required_level} />
              <span className="tabular text-right font-medium">{c.best_competency ?? <span className="font-normal text-muted-foreground">Unknown</span>}</span>
            </div>
          ))}
          {coverage.skills.length > 12 && <p className="mt-2 text-xs text-muted-foreground">12 of {coverage.skills.length}. All are listed below.</p>}
        </Panel>
        <Panel title="Capability distribution" hint="Required skills by where the team stands.">
          <SplitBar parts={[
            { id: 'covered', label: 'Covered', value: summary.covered, color: CHART.eucalyptus },
            { id: 'below', label: 'Below target', value: summary.below_target, color: CHART.amber },
            { id: 'gap', label: 'Gap or missing', value: summary.gap + summary.missing, color: CHART.critical },
            { id: 'unassessed', label: 'Not assessed', value: summary.unassessed, color: CHART.grey },
          ]} />
          <h4 className="mt-4 mb-1 text-[13px] font-semibold">Skills assessed per person</h4>
          <HBars max={summary.required_skills || undefined} data={[...members].sort((a, b) => a.display_name.localeCompare(b.display_name)).map((m) => ({ id: m.account_id, label: m.display_name, value: coverage.skills.filter((c) => m.skills?.[c.skill_key]).length, color: CHART.sage }))} format={(v) => `${v}/${summary.required_skills}`} />
        </Panel>
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter skills">
        {([['all', 'All skills'], ['gaps', 'Gaps only'], ['unassessed', 'Not assessed']] as const).map(([id, label]) => (
          <Button key={id} size="sm" variant={filter === id ? 'default' : 'outline'} onClick={() => setFilter(id)}>{label}</Button>
        ))}
      </div>

      <div className="space-y-3">
        {skills.length === 0 && <Empty title="No skills in this filter" />}
        {skills.map((s) => (
          <div key={s.skill_key} className="rounded-lg border p-4">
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
                <div className="text-xs font-semibold text-danger">Root problem (from assessment)</div>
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

function Row({ label, value, children }: { label: string; value: number | null; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      {children}
      <span className="text-right font-medium">{value === null ? '–' : value}</span>
    </div>
  );
}
