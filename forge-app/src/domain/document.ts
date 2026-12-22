/**
 * The shape of everything a person can download, print or paste. One model feeds the PDF, the
 * printed page and the plain text, so the three never disagree.
 */
export type Tone = 'success' | 'warning' | 'critical' | 'neutral';
export type EventKind = 'assessment' | 'change' | 'approval' | 'learning' | 'config' | 'sync';

export type Block =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string; muted?: boolean }
  | { type: 'quote'; text: string; who?: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'requirement'; id: string; statement: string; detail?: string; status: string; note?: string; quotes: Array<{ text: string; who?: string }> }
  | { type: 'panel'; tone: 'neutral' | 'accent' | 'warning'; title?: string; text: string }
  | { type: 'progress'; current: number; target: number; percent: number }
  | { type: 'step'; number: number; title: string; description: string; kind: string; minutes?: number; done: boolean }
  | { type: 'record'; title: string; badge: { text: string; tone: Tone }; fields: Array<[string, string]>; quote?: { text: string; who?: string } }
  | { type: 'event'; date: string; time: string; text: string; actor: string; kind: EventKind }
  | { type: 'signoff'; lines: string[] }
  | { type: 'table'; columns: string[]; rows: string[][] };

export interface ProjectRef {
  name: string;
  projectKey: string;
}

export interface Doc {
  slug: string;
  title: string;
  subtitle?: string;
  project: ProjectRef;
  audience: 'client' | 'internal';
  generatedAt: string;
  meta: Array<[string, string]>;
  blocks: Block[];
}

export const INTERNAL_NOTICE = 'Internal document. Not for client sharing.';

export const day = (iso: string) => iso.slice(0, 10);

export const fileName = (doc: Doc) => `ArchLens_${doc.project.projectKey}_${doc.slug}_${day(doc.generatedAt)}.pdf`;

const quoted = (q: { text: string; who?: string }) => `  "${q.text}"${q.who ? ` (${q.who})` : ''}`;

function plainLines(b: Block): string[] {
  switch (b.type) {
    case 'heading': return ['', b.text];
    case 'text': return [b.text];
    case 'quote': return [quoted(b)];
    case 'bullets': return b.items.map((i) => `- ${i}`);
    case 'table': return [b.columns.join(' | '), ...b.rows.map((r) => r.join(' | '))];
    case 'requirement': return [`${b.id} [${b.status}]: ${b.statement}`, ...(b.detail ? [b.detail] : []), ...b.quotes.map(quoted), ...(b.note ? [b.note] : [])];
    case 'panel': return [b.title ? `${b.title}: ${b.text}` : b.text];
    case 'progress': return [`Level ${b.current} of ${b.target} targeted; ${b.percent}% of steps done`];
    case 'step': return [`${b.number}. ${b.title} (${b.kind}${b.minutes === undefined ? '' : `, ${b.minutes} min`}, ${b.done ? 'done' : 'not done'})`, ...(b.description ? [b.description] : [])];
    case 'record': return [`${b.title} [${b.badge.text}]`, ...b.fields.map(([k, v]) => `${k}: ${v}`), ...(b.quote ? [quoted(b.quote)] : [])];
    case 'event': return [`${b.date} ${b.time} UTC | ${b.text} | ${b.actor}`];
    case 'signoff': return b.lines.map((l) => `${l}: ____________________`);
  }
}

export function toPlainText(doc: Doc): string {
  const lines = [`ArchLens | ${doc.project.name} (${doc.project.projectKey})`, doc.title, ...(doc.subtitle ? [doc.subtitle] : []), ...doc.meta.map(([k, v]) => `${k}: ${v}`)];
  return [...lines, ...doc.blocks.flatMap(plainLines)].join('\n');
}
