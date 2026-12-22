/**
 * Every document the app can produce. Client documents carry only what was agreed and asked;
 * skill, risk and team data appear in internal documents only.
 */
import type { ActivityRecord, AnalysisRecord, DecisionRecord } from '../app/records';
import type { Assessment, LearningPathView, Question, TeamAnalytics } from '../remote/clients';
import { day, type Block, type Doc, type EventKind, type ProjectRef, type Tone } from './document';
import { backupPlans, latestConfirmation, STALE_AFTER_DAYS, type StaleEvidence } from './followup';
import { changedFindings, type ImpactAssessment } from './impact';
import type { Valued } from './provenance';
import type { Recommendation, Scenario } from './scenarios';
import type { ChangeReport } from './types';

interface Common {
  project: ProjectRef;
  generatedAt: string;
}

const CHANGE_LABEL: Record<string, string> = { addition: 'New requirement', modification: 'Change to what was agreed', ambiguous: 'Needs clarification', unchanged: 'Already in scope' };
const OUTCOME_LABEL: Record<DecisionRecord['outcome'], string> = { approved: 'Approved', rejected: 'Not accepted', needs_changes: 'Needs changes before approval' };

const heading = (text: string): Block => ({ type: 'heading', text });
const text = (value: string, muted = false): Block => ({ type: 'text', text: value, muted });

/** "12 (Calculated)". The provenance label travels with every figure, on paper too. */
function figure(v: Valued<unknown>): string {
  if (v.value === null || v.value === undefined) return 'Unknown';
  const value = typeof v.value === 'boolean' ? (v.value ? 'Yes' : 'No') : typeof v.value === 'number' && !Number.isInteger(v.value) ? v.value.toFixed(1) : String(v.value);
  return `${value} (${v.kind[0].toUpperCase()}${v.kind.slice(1)})`;
}

function assumptionLines(assumptions: DecisionRecord['assumptions'], report: ChangeReport | null): string[] {
  const a = assumptions ?? {};
  const names = new Map((report?.findings ?? []).flatMap((f) => f.original_requirements.map((r) => [r.id, r.display_id] as const)));
  const lines: string[] = [];
  for (const [finding, days] of Object.entries(a.effortDays ?? {})) lines.push(`Effort for change ${finding}: ${days} day(s)`);
  if (a.includedFindingIds) lines.push(`Changes counted: ${a.includedFindingIds.join(', ') || 'none'}`);
  if (a.capacityDaysPerWeek !== undefined) lines.push(`Team capacity: ${a.capacityDaysPerWeek} day(s) per week`);
  if (a.addedCapacityDaysPerWeek !== undefined) lines.push(`Added capacity: ${a.addedCapacityDaysPerWeek} day(s) per week`);
  if (a.deferredRequirementIds?.length) lines.push(`Moved to later: ${a.deferredRequirementIds.map((id) => names.get(id) ?? id).join(', ')}`);
  if (a.deferredEffortDays !== undefined) lines.push(`Effort moved to later: ${a.deferredEffortDays} day(s)`);
  if (a.targetWeeks !== undefined) lines.push(`Target timeline: ${a.targetWeeks} week(s)`);
  return lines;
}

const TONE: Record<DecisionRecord['outcome'], Tone> = { approved: 'success', rejected: 'critical', needs_changes: 'warning' };

/** Internal notes, skill ratings and team details are deliberately left out. */
export function receiptDocument(input: Common & { analysis: AnalysisRecord; decision: DecisionRecord; report: ChangeReport | null; scenario: Scenario | null }): Doc {
  const { analysis, decision, report, scenario } = input;
  const findings = report ? changedFindings(report) : [];
  const agreed = new Map(findings.flatMap((f) => f.original_requirements.map((r) => [r.id, r] as const)));
  const blocks: Block[] = [heading(`Original agreement (baseline v${analysis.snapshotVersion})`)];

  if (!agreed.size) blocks.push({ type: 'panel', tone: 'neutral', text: 'Nothing in the agreed scope covers this request.' });
  for (const r of agreed.values()) {
    blocks.push({ type: 'requirement', id: r.display_id, statement: r.description, status: 'Approved', quotes: r.evidence.flatMap((e) => (e.quote ? [{ text: e.quote, who: 'Said then' }] : [])) });
  }

  blocks.push(heading('Incoming change'));
  if (!findings.length) blocks.push(text('No change to the agreed scope was found.'));
  for (const f of findings) {
    blocks.push({ type: 'panel', tone: 'accent', title: `Classification when analysed: ${CHANGE_LABEL[f.scope_change_type] ?? f.scope_change_type}`, text: f.incoming_claim });
    const { quote, verified } = f.incoming_evidence;
    if (quote) blocks.push({ type: 'quote', text: quote, who: verified ? 'In your words' : 'Quote not verified against the message' });
  }

  blocks.push(heading('Decision'), {
    type: 'record',
    title: `Plan ${decision.scenarioId}${scenario ? `: ${scenario.name}` : ''}`,
    badge: { text: OUTCOME_LABEL[decision.outcome], tone: TONE[decision.outcome] },
    fields: [['Decision date', day(decision.decidedAt)]],
  });
  if (decision.outcome === 'approved' && findings.some((f) => f.scope_change_type === 'ambiguous')) {
    blocks.push(text('At least one request was classified as needing clarification when analysed, and the decision was recorded afterwards. Both are kept as they were.', true));
  }

  const assumptions = assumptionLines(decision.assumptions, report);
  blocks.push(heading('Assumptions (entered by the team, not measured)'));
  blocks.push(assumptions.length ? { type: 'bullets', items: assumptions } : text('None entered.'));

  if (decision.outcome === 'approved') {
    const c = latestConfirmation(decision);
    blocks.push(heading('Client confirmation'));
    if (c) blocks.push(text(`Confirmed by ${c.agreedBy} on ${c.agreedOn}.`), { type: 'quote', text: c.words, who: c.agreedBy });
    else blocks.push({ type: 'panel', tone: 'warning', text: 'Awaiting your confirmation.' });
  }

  return {
    slug: 'scope-change-record',
    title: 'Scope change record',
    subtitle: `Request: ${analysis.incomingLabel ?? 'Client request'}`,
    project: input.project,
    audience: 'client',
    generatedAt: input.generatedAt,
    meta: [['Request date', day(analysis.createdAt)], ['Compared against', `Baseline v${analysis.snapshotVersion}`], ['Decision date', day(decision.decidedAt)]],
    blocks,
  };
}

export function questionsDocument(input: Common & { questions: Pick<Question, 'question' | 'priority'>[] }): Doc {
  const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const ordered = [...input.questions].sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
  return {
    slug: 'open-questions',
    title: 'Points to confirm before we lock the scope',
    project: input.project,
    audience: 'client',
    generatedAt: input.generatedAt,
    meta: [['Open questions', String(ordered.length)]],
    blocks: [text('Could you confirm these points?'), { type: 'table', columns: ['No.', 'Question', 'Your answer'], rows: ordered.map((q, i) => [String(i + 1), q.question.trim(), '']) }],
  };
}

export interface BaselineSnapshot {
  version: number;
  label: string;
  created_at: string;
  snapshot_json: { items: Array<Record<string, any>> };
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export function baselineDocument(input: Common & { snapshot: BaselineSnapshot }): Doc {
  const { snapshot } = input;
  const items = snapshot.snapshot_json.items;
  const kinds = new Map<string, number>();
  for (const item of items) if (item.item_type) kinds.set(String(item.item_type), (kinds.get(String(item.item_type)) ?? 0) + 1);
  const breakdown = [...kinds].map(([kind, n]) => count(n, kind.replace(/_/g, ' '))).join(', ');
  const plain = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

  const blocks: Block[] = [
    heading('Summary'),
    text(`Baseline v${snapshot.version} records ${count(items.length, 'approved item')}${breakdown ? ` (${breakdown})` : ''}, frozen on ${day(snapshot.created_at)}. Each is shown with the words it came from where a quote is on record.`),
    heading('Approved requirements'),
  ];
  for (const item of items) {
    const quotes = ((item.evidence ?? []) as Array<{ quote?: string | null; speaker?: string | null }>).filter((e) => e.quote);
    const own = quotes.find((e) => plain(e.quote!) === plain(item.description ?? ''));
    // when the description is the quote itself, print it once with its speaker
    const statement = own ? own.quote! : item.description || item.title;
    blocks.push({
      type: 'requirement',
      id: item.display_id,
      statement,
      detail: !own && item.title && item.title !== statement ? item.title : undefined,
      status: 'Approved',
      note: item.evidence_status === 'tentative' ? 'Stated tentatively in the source.' : item.evidence_status === 'inferred' ? 'Inferred from the source, not stated outright.' : undefined,
      quotes: quotes.map((e) => ({ text: e === own ? '' : e.quote!, who: e.speaker ?? undefined })),
    });
  }
  blocks.push(heading('Approval record'), {
    type: 'signoff',
    lines: ['Client name and signature', 'Date'],
  });
  return {
    slug: `signed-off-scope-v${snapshot.version}`,
    title: `Signed-off scope, baseline v${snapshot.version}`,
    subtitle: 'Approved requirements record',
    project: input.project,
    audience: 'client',
    generatedAt: input.generatedAt,
    meta: [['Label', snapshot.label], ['Frozen', day(snapshot.created_at)], ['Requirements', String(items.length)]],
    blocks,
  };
}

export function analysisDocument(input: Common & { analysis: AnalysisRecord; report: ChangeReport }): Doc {
  const { analysis, report } = input;
  const blocks: Block[] = [heading('Message as received'), { type: 'quote', text: analysis.incomingText }, heading('Findings')];
  for (const f of report.findings) {
    blocks.push(text(`F${f.index + 1}. ${f.incoming_claim}`), text(`${CHANGE_LABEL[f.scope_change_type] ?? f.scope_change_type}, confidence ${f.confidence}. ${f.explanation}`, true));
    if (f.incoming_evidence.quote) blocks.push({ type: 'quote', text: f.incoming_evidence.quote, who: f.incoming_evidence.verified ? 'Client now' : 'Client now, quote not verified' });
    for (const r of f.original_requirements) blocks.push({ type: 'quote', text: r.evidence[0]?.quote ?? r.description, who: `Approved ${r.display_id}` });
  }
  return {
    slug: 'change-analysis',
    title: 'Change analysis',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Request', analysis.incomingLabel ?? 'Client request'], ['Compared against', `Baseline v${analysis.snapshotVersion}`], ['Statements checked', String(report.findings.length)]],
    blocks,
  };
}

export function planDocument(input: Common & { analysis: AnalysisRecord; report: ChangeReport | null; impact: ImpactAssessment; scenarios: Scenario[]; recommendation: Recommendation }): Doc {
  const { analysis, impact, scenarios, recommendation } = input;
  const row = (label: string, pick: (s: Scenario) => Valued<unknown>) => [label, ...scenarios.map((s) => figure(pick(s)))];
  const blocks: Block[] = [
    heading('Delivery impact'),
    {
      type: 'table',
      columns: ['Measure', 'Value'],
      rows: [
        ['New requirements', figure(impact.scope.added)],
        ['Modified requirements', figure(impact.scope.modified)],
        ['Need clarification', figure(impact.scope.ambiguous)],
        ['Skills required', figure(impact.skills.required)],
        ['Skill gaps', figure(impact.skills.gaps)],
        ['Skills not assessed', figure(impact.skills.unassessed)],
        ['Affected Jira issues', figure(impact.jira.affectedIssues)],
        ['Extra effort (days)', figure(impact.delivery.effortDays)],
        ['Extra time (weeks)', figure(impact.delivery.weeks)],
      ],
    },
    heading('Plans compared'),
    {
      type: 'table',
      columns: ['Measure', ...scenarios.map((s) => `Plan ${s.id}: ${s.name}`)],
      rows: [
        row('Skills covered', (s) => s.skills.covered),
        row('Skills uncovered', (s) => s.skills.uncovered),
        row('Skills not assessed', (s) => s.skills.unknown),
        row('Extra effort (days)', (s) => s.timeline.effortDays),
        row('Extra time (weeks)', (s) => s.timeline.weeks),
        row('Within target', (s) => s.timeline.withinTarget),
      ],
    },
    text(`Rule-based suggestion: Plan ${recommendation.scenarioId}. It does not know your client or budget.`),
    { type: 'bullets', items: recommendation.reasons },
  ];
  const assumptions = assumptionLines(analysis.assumptions, input.report);
  blocks.push(heading('Assumptions (entered by the team, not measured)'), assumptions.length ? { type: 'bullets', items: assumptions } : text('None entered.'));
  blocks.push(heading('Risks'));
  blocks.push(impact.risks.length ? { type: 'table', columns: ['Severity', 'Risk', 'Why'], rows: impact.risks.map((r) => [r.severity, r.title, r.detail]) } : text('No risks found by the rules.'));
  return {
    slug: 'delivery-impact-and-plans',
    title: 'Delivery impact and plans',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Request', analysis.incomingLabel ?? 'Client request'], ['Compared against', `Baseline v${analysis.snapshotVersion}`]],
    blocks,
  };
}

const eventKind = (type: string): EventKind =>
  /^(assessment|team)/.test(type) ? (type.startsWith('team') ? 'config' : 'assessment')
    : /^learning/.test(type) ? 'learning'
    : /^(decision|client|scope\.item|scope\.baseline)/.test(type) ? 'approval'
    : /^(analysis|simulator|reply|drift)/.test(type) ? 'change'
    : /^jira/.test(type) ? 'sync'
    : 'config';

export function historyDocument(input: Common & { decisions: DecisionRecord[]; activity: ActivityRecord[]; names: Map<string, string> }): Doc {
  const name = (id: string) => input.names.get(id) ?? (id.startsWith('system:') ? 'ArchLens' : id);
  const dates = [...input.activity.map((a) => a.at), ...input.decisions.map((d) => d.decidedAt)].map(day).sort();
  const period = !dates.length ? 'No entries' : dates[0] === dates.at(-1) ? dates[0] : `${dates[0]} to ${dates.at(-1)}`;
  const blocks: Block[] = [heading('Decision register')];
  if (!input.decisions.length) blocks.push(text('No decisions recorded yet.'));
  for (const d of input.decisions) {
    const c = latestConfirmation(d);
    blocks.push({
      type: 'record',
      title: `Plan ${d.scenarioId}`,
      badge: { text: OUTCOME_LABEL[d.outcome], tone: TONE[d.outcome] },
      fields: [['Date', day(d.decidedAt)], ['Decided by', name(d.decidedBy)], ['Jira', d.jira.issueKey ?? 'None'], ['Client reply', c ? `${c.agreedBy}, ${c.agreedOn}` : 'None recorded'], ['Notes', d.notes || 'None']],
      quote: c ? { text: c.words, who: c.agreedBy } : undefined,
    });
  }
  blocks.push(heading('Activity timeline'));
  if (!input.activity.length) blocks.push(text('No activity yet.'));
  for (const a of input.activity) blocks.push({ type: 'event', date: day(a.at), time: a.at.slice(11, 16), text: a.message, actor: name(a.actor), kind: eventKind(a.type) });
  return {
    slug: 'decision-history',
    title: 'Decision and activity history',
    subtitle: 'Audit trail and decision register. Times are UTC.',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Decisions', String(input.decisions.length)], ['Activity entries', String(input.activity.length)], ['Period', period]],
    blocks,
  };
}

export function teamDocument(input: Common & { analytics: TeamAnalytics; stale: StaleEvidence[] }): Doc {
  const { analytics: a, stale } = input;
  const who = new Map(a.members.map((m) => [m.account_id, m.display_name]));
  const blocks: Block[] = [
    text(`Built only from recorded assessments and manager ratings. Proficient means ${a.gap_threshold}+ out of 100. A dash means no evidence, which is unknown, not zero.`, true),
    heading('Skills by person'),
    a.heatmap.length
      ? { type: 'table', columns: ['Skill', ...a.members.map((m) => m.display_name), 'Best'], rows: a.heatmap.map((h) => [h.name, ...a.members.map((m) => String(h.cells[m.account_id] ?? '-')), String(h.best)]) }
      : text('No skill evidence recorded yet.'),
    heading('Critical gaps'),
    a.critical_gaps.length
      ? { type: 'table', columns: ['Skill', 'Type', 'Detail'], rows: a.critical_gaps.map((g) => [g.skill, g.kind === 'team_gap' ? 'Team gap' : 'Single point of failure', g.detail]) }
      : text('Every assessed skill has at least two proficient people.'),
  ];
  const backups = backupPlans(a);
  if (backups.length) {
    blocks.push(heading('Backup plan'), {
      type: 'table',
      columns: ['Skill', 'Only holder', 'Train next', 'Not assessed'],
      rows: backups.map((b) => [b.skill, b.holder.displayName, b.candidate ? `${b.candidate.displayName} (at ${b.candidate.level})` : 'No one known yet', b.notAssessed.join(', ')]),
    });
  }
  if (stale.length) {
    blocks.push(heading(`Not updated in over ${STALE_AFTER_DAYS} days`), { type: 'bullets', items: stale.map((s) => `${who.get(s.accountId) ?? s.accountId}: ${s.skillName}, last updated ${day(s.updatedAt)}`) });
  }
  return {
    slug: 'team-skills',
    title: 'Team skills report',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Team members', String(a.members.length)], ['Evidence points', String(a.evidence_points)]],
    blocks,
  };
}

export function learningDocument(input: Common & { path: LearningPathView; person: string }): Doc {
  const { path: p, person } = input;
  const nodes = p.path?.nodes ?? [];
  const objectives = p.path?.learning_objectives ?? [];
  const criteria = p.path?.success_criteria ?? [];
  const percent = Math.round(p.progress_percent ?? 0);
  const blocks: Block[] = [];
  if (p.source === 'fixture') blocks.push({ type: 'panel', tone: 'warning', text: 'Local sample content, not model output.' });
  blocks.push({ type: 'progress', current: p.current_competency, target: p.target_competency, percent });
  if (objectives.length) blocks.push(heading('Objectives'), { type: 'bullets', items: objectives });
  blocks.push(heading('Learning roadmap'));
  if (!nodes.length) blocks.push(text('No steps yet.'));
  for (const n of nodes) {
    blocks.push({ type: 'step', number: n.node_number, title: n.scope ?? n.node_type, description: n.description ?? '', kind: n.node_type, minutes: n.estimated_duration_minutes, done: p.completed_nodes.includes(n.node_number) });
  }
  if (criteria.length) blocks.push(heading('Assessment and success criteria'), { type: 'bullets', items: criteria });
  return {
    slug: 'learning-path',
    title: `Learning path: ${p.skill_name}`,
    subtitle: 'Individual learning plan',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Person', person], ['Level', `${p.current_competency} to ${p.target_competency}`], ['Progress', `${percent}% of steps done`], ['Created', day(p.created_at)]],
    blocks,
  };
}

/** Scores only. Questions and answers stay in the app. */
export function assessmentDocument(input: Common & { assessment: Assessment; person: string }): Doc {
  const { assessment: a, person } = input;
  const skills = a.result?.skills ?? [];
  const missed = skills.flatMap((s) => s.missed_concepts.map((c) => `${s.skill_name}: ${c}`));
  const blocks: Block[] = [
    heading('Results'),
    { type: 'table', columns: ['Skill', 'Score (of 100)', 'Level', 'Needed', 'Correct'], rows: skills.map((s) => [s.skill_name, String(s.competency), s.level, s.required_level == null ? '' : String(s.required_level), `${s.correct} of ${s.questions}`]) },
  ];
  if (skills.some((s) => s.confidence === 'low')) blocks.push(text('Some skills had few questions: treat those scores as a rough signal.', true));
  if (missed.length) blocks.push(heading('Concepts to revisit'), { type: 'bullets', items: missed });
  return {
    slug: 'assessment-result',
    title: 'Skill assessment result',
    project: input.project,
    audience: 'internal',
    generatedAt: input.generatedAt,
    meta: [['Person', person], ...(a.title && a.title !== 'Assessment' ? [['Assessment', a.title] as [string, string]] : []), ['Submitted', a.submitted_at ? day(a.submitted_at) : '']],
    blocks,
  };
}
