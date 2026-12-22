/**
 * The ArchLens document design system: lays a document model out on A4 with real, selectable text.
 * PDFKit is used because its font engine shapes Indic scripts. The PDFKit class and the font files are
 * passed in, so the same code runs in the browser and in a Node script.
 */
import { day, INTERNAL_NOTICE, type Block, type Doc, type EventKind, type Tone } from '../../../../../src/domain/document';

export interface PdfAssets {
  regular: Uint8Array;
  semibold: Uint8Array;
  bold: Uint8Array;
  devanagari: Uint8Array;
  devanagariBold: Uint8Array;
  emoji: Uint8Array;
  logo: string;
}

type Weight = 'regular' | 'semibold' | 'bold';
interface Style { size: number; weight?: Weight; color?: string; leading?: number }
interface Run { text: string; font: string; width: number }
type Line = Run[];

const C = {
  ink: '#252C29', brand: '#47796B', teal: '#286B68', muted: '#69736D', rule: '#DFE3DF', tint: '#EDF3EF',
  surface: '#F5F6F4', copper: '#C17A54', amber: '#D39B46', amberInk: '#8A5F14', amberTint: '#FBF3E6', critical: '#A33B34', criticalTint: '#F8E9E7', white: '#FFFFFF',
};
const TONE: Record<Tone, [ink: string, fill: string]> = { success: [C.teal, C.tint], warning: [C.amberInk, C.amberTint], critical: [C.critical, C.criticalTint], neutral: [C.muted, C.surface] };

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const WIDTH = PAGE.width - MARGIN * 2;
const BOTTOM = PAGE.height - 56;
const CONTINUED_TOP = 70;
const LOGO_RATIO = 274 / 1584;

/** 24x24 outline icons (Lucide geometry). */
const ICONS = {
  article: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z M14 2v4a2 2 0 0 0 2 2h4 M8 13h8 M8 17h8',
  video: 'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z M16 11l6-4v10l-6-4',
  audio: 'M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3',
  assessment: 'M9 2h6v4H9z M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M9 14l2 2 4-4',
  change: 'M3 7h14l-4-4 M21 17H7l4 4',
  approval: 'M20 6 9 17l-5-5',
  learning: 'M22 10 12 5 2 10l10 5 10-5Z M6 12v5c3 3 9 3 12 0v-5',
  config: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M13 5v4h4V5z M7 15v4h4v-4z',
  sync: 'M21 12a9 9 0 0 1-15.5 6.2L3 16 M3 12a9 9 0 0 1 15.5-6.2L21 8 M21 3v5h-5 M3 21v-5h5',
};
const STEP_ICON: Record<string, keyof typeof ICONS> = { article: 'article', document: 'article', video: 'video', audio: 'audio' };

export function renderPdf(PDFDocument: any, assets: PdfAssets, doc: Doc): Promise<{ parts: Uint8Array[]; replaced: boolean; pages: number }> {
  const pdf = new PDFDocument({
    size: 'A4', margin: 0, bufferPages: true, font: assets.regular,
    info: { Title: `${doc.title} | ${doc.project.name}`, Author: 'ArchLens for Jira', Creator: 'ArchLens for Jira' },
  });
  const parts: Uint8Array[] = [];
  pdf.on('data', (chunk: Uint8Array) => parts.push(chunk));

  const faces: Record<string, Uint8Array> = { regular: assets.regular, semibold: assets.semibold, bold: assets.bold, deva: assets.devanagari, devaBold: assets.devanagariBold, emoji: assets.emoji };
  for (const [name, data] of Object.entries(faces)) pdf.registerFont(name, data);
  const coverage = new Map<string, any>();
  const has = (font: string, code: number) => {
    if (!coverage.has(font)) {
      pdf.font(font);
      coverage.set(font, pdf._font.font);
    }
    return coverage.get(font).hasGlyphForCodePoint(code) as boolean;
  };

  let replaced = false;
  function fontFor(ch: string, weight: Weight, previous: string): [string, string] {
    const code = ch.codePointAt(0)!;
    const deva = weight === 'regular' ? 'deva' : 'devaBold';
    if (code === 0x200c || code === 0x200d || /\p{M}/u.test(ch)) return [previous || weight, ch];
    if ((code >= 0x900 && code <= 0x97f) || (code >= 0xa8e0 && code <= 0xa8ff)) return [deva, ch];
    if (has(weight, code)) return [weight, ch];
    if (has('emoji', code)) return ['emoji', ch];
    if (has(deva, code)) return [deva, ch];
    replaced = true;
    return [weight, '?'];
  }

  function runs(word: string, style: Style): Run[] {
    const weight = style.weight ?? 'regular';
    const out: Array<{ text: string; font: string }> = [];
    for (const ch of word.replace(/[\uFE0E\uFE0F]/g, '')) {
      const [font, glyph] = fontFor(ch, weight, out.at(-1)?.font ?? '');
      if (out.at(-1)?.font === font) out.at(-1)!.text += glyph;
      else out.push({ text: glyph, font });
    }
    return out.map((r) => ({ ...r, width: pdf.font(r.font).fontSize(style.size).widthOfString(r.text) }));
  }

  const widthOf = (line: Line) => line.reduce((sum, r) => sum + r.width, 0);

  function wrap(value: string, style: Style, width: number): Line[] {
    const lines: Line[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let line: Line = [];
      let used = 0;
      const push = () => {
        lines.push(line);
        line = [];
        used = 0;
      };
      for (const word of paragraph.split(/(\s+)/)) {
        if (!word) continue;
        const space = /^\s+$/.test(word);
        let pieces = runs(space ? ' ' : word, style);
        const size = widthOf(pieces);
        if (used + size > width && line.length) {
          push();
          if (space) continue;
        }
        if (size > width) {
          for (const piece of pieces) {
            for (const ch of piece.text) {
              const [run] = runs(ch, style);
              if (used + run.width > width && line.length) push();
              line.push(run);
              used += run.width;
            }
          }
          continue;
        }
        line.push(...pieces);
        used += size;
      }
      push();
    }
    return lines;
  }

  const lineHeight = (style: Style) => style.size * (style.leading ?? 1.45);
  const textHeight = (lines: Line[], style: Style) => lines.length * lineHeight(style);

  function drawLine(line: Line, x: number, top: number, style: Style) {
    const merged: Run[] = [];
    for (const r of line) {
      const last = merged.at(-1);
      if (last && last.font === r.font) {
        last.text += r.text;
        last.width += r.width;
      } else merged.push({ ...r });
    }
    const baseline = top + style.size * 1.08;
    let at = x;
    for (const r of merged) {
      pdf.font(r.font).fontSize(style.size).fillColor(style.color ?? C.ink).text(r.text, at, baseline, { lineBreak: false, baseline: 'alphabetic' });
      at += r.width;
    }
  }

  function write(lines: Line[], x: number, top: number, style: Style): number {
    lines.forEach((line, i) => drawLine(line, x, top + i * lineHeight(style), style));
    return top + textHeight(lines, style);
  }

  const single = (value: string, x: number, top: number, style: Style, align: 'left' | 'right' = 'left', max = WIDTH) => {
    const line = wrap(value, style, max)[0] ?? [];
    drawLine(line, align === 'right' ? x - widthOf(line) : x, top, style);
    return widthOf(line);
  };

  let y = MARGIN;
  const newPage = () => {
    pdf.addPage();
    y = CONTINUED_TOP;
  };
  const room = (needed: number) => {
    if (y + needed > BOTTOM && y > CONTINUED_TOP) newPage();
  };

  /** Flows long text across pages line by line. */
  function flow(value: string, style: Style, x = MARGIN, width = WIDTH) {
    for (const line of wrap(value, style, width)) {
      room(lineHeight(style));
      drawLine(line, x, y, style);
      y += lineHeight(style);
    }
  }

  const rule = (at: number, x = MARGIN, width = WIDTH) => pdf.moveTo(x, at).lineTo(x + width, at).lineWidth(0.6).strokeColor(C.rule).stroke();
  const box = (x: number, top: number, width: number, height: number, fill: string, stroke?: string) => {
    pdf.roundedRect(x, top, width, height, 6).fill(fill);
    if (stroke) pdf.roundedRect(x, top, width, height, 6).lineWidth(0.6).strokeColor(stroke).stroke();
  };
  const icon = (name: keyof typeof ICONS, x: number, top: number, size: number, color: string) => {
    pdf.save().translate(x, top).scale(size / 24).path(ICONS[name]).lineWidth(2).lineCap('round').lineJoin('round').strokeColor(color).stroke().restore();
  };
  const badge = (label: string, tone: Tone, right: number, top: number) => {
    const style: Style = { size: 8, weight: 'semibold', color: TONE[tone][0] };
    const width = widthOf(wrap(label, style, 200)[0]) + 16;
    pdf.roundedRect(right - width, top, width, 15, 7.5).fill(TONE[tone][1]);
    single(label, right - width + 8, top + 1.6, style);
    return width;
  };

  function header() {
    pdf.image(assets.logo, MARGIN, MARGIN - 8, { width: 150, height: 150 * LOGO_RATIO });
    single('Project intelligence for Jira', MARGIN, MARGIN + 22, { size: 8.5, color: C.muted });
    const right = PAGE.width - MARGIN;
    single(doc.project.name, right, MARGIN - 9, { size: 10.5, weight: 'semibold' }, 'right', 250);
    single(`Jira project ${doc.project.projectKey}`, right, MARGIN + 7, { size: 8.5, color: C.muted }, 'right');
    single(`Generated ${day(doc.generatedAt)}`, right, MARGIN + 20, { size: 8.5, color: C.muted }, 'right');
    rule(MARGIN + 42);
    y = MARGIN + 60;
  }

  function title() {
    flow(doc.title, { size: 23, weight: 'bold', leading: 1.25 });
    if (doc.subtitle) flow(doc.subtitle, { size: 11, color: C.muted });
    y += 8;
    if (doc.audience === 'internal') {
      const [label, rest] = INTERNAL_NOTICE.split('. ');
      const first: Style = { size: 8.5, weight: 'bold', color: C.amberInk };
      box(MARGIN, y, WIDTH, 22, C.amberTint);
      const used = single(label.toUpperCase(), MARGIN + 10, y + 4.5, first);
      single(rest, MARGIN + 18 + used, y + 4.5, { size: 8.5, color: C.amberInk });
      y += 32;
    }
  }

  function metadata() {
    if (!doc.meta.length) return;
    const columns = Math.min(doc.meta.length, 4);
    const cell = WIDTH / columns;
    const key: Style = { size: 8.5, color: C.muted };
    const value: Style = { size: 10, weight: 'semibold' };
    const rows: Array<Array<[string, Line[]]>> = [];
    for (let i = 0; i < doc.meta.length; i += columns) rows.push(doc.meta.slice(i, i + columns).map(([k, v]) => [k, wrap(v, value, cell - 24)]));
    const heights = rows.map((row) => lineHeight(key) + Math.max(...row.map(([, lines]) => textHeight(lines, value))) + 12);
    const total = heights.reduce((a, b) => a + b, 0) + 6;
    room(total);
    box(MARGIN, y, WIDTH, total, C.surface);
    let top = y + 8;
    rows.forEach((row, r) => {
      row.forEach(([k, lines], c) => {
        single(k, MARGIN + 12 + c * cell, top, key, 'left', cell - 24);
        write(lines, MARGIN + 12 + c * cell, top + lineHeight(key), value);
      });
      top += heights[r];
    });
    y += total + 6;
  }

  function sectionHeading(label: string, following: number) {
    y += 6;
    room(28 + following);
    const style: Style = { size: 13, weight: 'semibold', color: C.teal };
    write(wrap(label, style, WIDTH), MARGIN, y, style);
    y += lineHeight(style) + 3;
    rule(y);
    y += 8;
  }

  const body: Style = { size: 10 };
  const small: Style = { size: 8.5, color: C.muted };

  function quoteLayout(q: { text: string; who?: string }, width: number) {
    const text: Style = { size: 10 };
    const lines = q.text ? wrap(`\u201C${q.text}\u201D`, text, width - 14) : [];
    const who = q.who ? wrap(q.who, small, width - 14) : [];
    return { lines, who, text, height: textHeight(lines, text) + textHeight(who, small) };
  }

  function drawQuote(q: ReturnType<typeof quoteLayout>, x: number, top: number) {
    if (q.lines.length) pdf.rect(x, top + 2, 1, Math.max(q.height - 4, 8)).fill(C.brand);
    const after = write(q.lines, x + (q.lines.length ? 12 : 0), top, q.text);
    return write(q.who, x + (q.lines.length ? 12 : 0), after, small);
  }

  /** Each block reports its height first, so it is never split when it can fit on one page. */
  function measure(block: Block): { height: number; draw: () => void } {
    switch (block.type) {
      case 'text': {
        const style: Style = block.muted ? { size: 9, color: C.muted } : body;
        return { height: textHeight(wrap(block.text, style, WIDTH), style) + 6, draw: () => { flow(block.text, style); y += 6; } };
      }
      case 'bullets': {
        const items = block.items.map((item) => wrap(item, body, WIDTH - 16));
        const height = items.reduce((sum, lines) => sum + textHeight(lines, body) + 2, 4);
        return {
          height,
          draw: () => {
            for (const lines of items) {
              lines.forEach((line, i) => {
                room(lineHeight(body));
                if (i === 0) pdf.circle(MARGIN + 4, y + 7, 1.6).fill(C.brand);
                drawLine(line, MARGIN + 16, y, body);
                y += lineHeight(body);
              });
              y += 2;
            }
            y += 4;
          },
        };
      }
      case 'quote': {
        const q = quoteLayout(block, WIDTH - 24);
        const height = q.height + 16;
        return { height: height + 8, draw: () => { box(MARGIN, y, WIDTH, height, C.surface); drawQuote(q, MARGIN + 12, y + 8); y += height + 8; } };
      }
      case 'panel': {
        const [ink, fill] = block.tone === 'warning' ? [C.amberInk, C.amberTint] : block.tone === 'accent' ? [C.teal, C.tint] : [C.muted, C.surface];
        const heading: Style = { size: 8.5, weight: 'semibold', color: ink };
        const text: Style = { size: 10.5 };
        const head = block.title ? wrap(block.title, heading, WIDTH - 28) : [];
        const lines = wrap(block.text, text, WIDTH - 28);
        const height = textHeight(head, heading) + textHeight(lines, text) + 18;
        return {
          height: height + 8,
          draw: () => {
            box(MARGIN, y, WIDTH, height, fill, block.tone === 'accent' ? C.brand : undefined);
            write(lines, MARGIN + 14, write(head, MARGIN + 14, y + 9, heading), text);
            y += height + 8;
          },
        };
      }
      case 'requirement': {
        const inner = WIDTH - 28;
        const statement: Style = { size: 10.5 };
        const lines = wrap(block.statement, statement, inner);
        const detail = block.detail ? wrap(block.detail, small, inner) : [];
        const quotes = block.quotes.filter((q) => q.text || q.who).map((q) => quoteLayout(q, inner));
        const note: Style = { size: 8.5, color: C.amberInk };
        const noted = block.note ? wrap(block.note, note, inner) : [];
        const height = 30 + textHeight(lines, statement) + textHeight(detail, small) + quotes.reduce((s, q) => s + q.height + 4, 0) + textHeight(noted, note) + 10;
        return {
          height: height + 8,
          draw: () => {
            box(MARGIN, y, WIDTH, height, C.white, C.rule);
            single(block.id, MARGIN + 14, y + 9, { size: 9.5, weight: 'bold', color: C.teal });
            badge(block.status, 'success', PAGE.width - MARGIN - 10, y + 8);
            let top = write(lines, MARGIN + 14, y + 30, statement);
            top = write(detail, MARGIN + 14, top, small);
            for (const q of quotes) top = drawQuote(q, MARGIN + 14, top + 4);
            write(noted, MARGIN + 14, top, note);
            y += height + 8;
          },
        };
      }
      case 'progress': {
        const height = 46;
        return {
          height: height + 8,
          draw: () => {
            box(MARGIN, y, WIDTH, height, C.white, C.rule);
            single(`Current level ${block.current}`, MARGIN + 14, y + 9, { size: 10, weight: 'semibold' });
            single(`Target level ${block.target}`, PAGE.width - MARGIN - 14, y + 9, { size: 10, weight: 'semibold', color: C.teal }, 'right');
            const track = WIDTH - 28;
            const at = (v: number) => MARGIN + 14 + (track * Math.max(0, Math.min(100, v))) / 100;
            pdf.roundedRect(MARGIN + 14, y + 28, track, 7, 3.5).fill(C.surface);
            pdf.roundedRect(MARGIN + 14, y + 28, at(block.current) - MARGIN - 14, 7, 3.5).fill(C.brand);
            pdf.rect(at(block.target) - 0.75, y + 24, 1.5, 15).fill(C.copper);
            y += height + 8;
          },
        };
      }
      case 'step': {
        const x = MARGIN + 34;
        const inner = WIDTH - 34 - 24;
        const heading: Style = { size: 10.5, weight: 'semibold' };
        const head = wrap(block.title, heading, inner);
        const lines = block.description ? wrap(block.description, { size: 9.5 }, inner) : [];
        const meta = [block.kind, block.minutes === undefined ? '' : `${block.minutes} minutes`, block.done ? 'Completed' : 'Not started'].filter(Boolean).join('  \u00B7  ');
        const height = textHeight(head, heading) + lineHeight(small) + textHeight(lines, { size: 9.5 }) + 12;
        return {
          height: height + 5,
          draw: () => {
            pdf.circle(MARGIN + 11, y + 14, 11).fill(block.done ? C.brand : C.tint);
            const number = String(block.number);
            const style: Style = { size: 9.5, weight: 'bold', color: block.done ? C.white : C.teal };
            single(number, MARGIN + 11 - widthOf(wrap(number, style, 40)[0]) / 2, y + 7, style);
            box(x, y, WIDTH - 34, height, C.white, C.rule);
            icon(STEP_ICON[block.kind] ?? 'article', PAGE.width - MARGIN - 28, y + 10, 15, C.brand);
            let top = write(head, x + 12, y + 5, heading);
            top = write(wrap(meta, small, inner), x + 12, top, small);
            write(lines, x + 12, top + 1, { size: 9.5 });
            y += height + 5;
          },
        };
      }
      case 'record': {
        const inner = WIDTH - 28;
        const label = 92;
        const fields = block.fields.map(([k, v]) => [k, wrap(v, body, inner - label)] as const);
        const quote = block.quote ? quoteLayout(block.quote, inner) : null;
        const heading: Style = { size: 11.5, weight: 'semibold' };
        const head = wrap(block.title, heading, inner - 150);
        const height = textHeight(head, heading) + fields.reduce((s, [, lines]) => s + textHeight(lines, body), 0) + (quote ? quote.height + 8 : 0) + 24;
        return {
          height: height + 8,
          draw: () => {
            box(MARGIN, y, WIDTH, height, C.white, C.rule);
            badge(block.badge.text, block.badge.tone, PAGE.width - MARGIN - 10, y + 10);
            let top = write(head, MARGIN + 14, y + 9, heading) + 6;
            for (const [k, lines] of fields) {
              single(k, MARGIN + 14, top + 1, small);
              top = write(lines, MARGIN + 14 + label, top, body);
            }
            if (quote) drawQuote(quote, MARGIN + 14, top + 8);
            y += height + 8;
          },
        };
      }
      case 'event': {
        const x = MARGIN + 62;
        const inner = WIDTH - 62;
        const lines = wrap(block.text, { size: 9.5 }, inner);
        const height = textHeight(lines, { size: 9.5 }) + lineHeight(small) + 9;
        return {
          height,
          draw: () => {
            single(block.time, MARGIN, y, { size: 9, weight: 'semibold', color: C.muted });
            pdf.moveTo(MARGIN + 46, y + 18).lineTo(MARGIN + 46, y + height - 1).lineWidth(0.8).strokeColor(C.rule).stroke();
            icon(block.kind as EventKind, MARGIN + 40, y + 1, 12, block.kind === 'approval' ? C.copper : C.brand);
            write(wrap(block.actor, small, inner), x, write(lines, x, y, { size: 9.5 }), small);
            y += height;
          },
        };
      }
      case 'signoff': {
        const height = 62;
        return {
          height: height + 8,
          draw: () => {
            box(MARGIN, y, WIDTH, height, C.surface);
            const cell = (WIDTH - 28) / block.lines.length;
            block.lines.forEach((label, n) => {
              const x = MARGIN + 14 + n * cell;
              rule(y + 36, x, cell - 24);
              single(label, x, y + 42, small, 'left', cell - 24);
            });
            y += height + 8;
          },
        };
      }
      case 'table':
        return table(block);
      case 'heading':
        return { height: 40, draw: () => sectionHeading(block.text, 40) };
    }
  }

  function table(block: Extract<Block, { type: 'table' }>): { height: number; draw: () => void } {
    const size = block.columns.length > 4 ? 8 : 9;
    const cell: Style = { size, leading: 1.4 };
    const head: Style = { size, weight: 'semibold', color: C.teal, leading: 1.4 };
    const fixed: Record<string, number> = { 'No.': 34, Severity: 60 };
    const weights = block.columns.map((c, i) => fixed[c] ?? Math.max(1, Math.min(4, Math.max(c.length, ...block.rows.map((r) => r[i]?.length ?? 0)) / 14)));
    const flexible = WIDTH - block.columns.reduce((s, c) => s + (fixed[c] ?? 0), 0);
    const share = block.columns.reduce((s, c, i) => s + (fixed[c] ? 0 : weights[i]), 0);
    const widths = block.columns.map((c, i) => fixed[c] ?? (flexible * weights[i]) / share);
    const layout = (row: string[], style: Style) => {
      const cells = row.map((value, i) => wrap(value, style, widths[i] - 12));
      return { cells, height: Math.max(...cells.map((l) => textHeight(l, style))) + 10 };
    };
    const header = layout(block.columns, head);
    const rows = block.rows.map((r) => layout(r, cell));
    const paint = (row: ReturnType<typeof layout>, style: Style, fill?: string) => {
      if (fill) pdf.rect(MARGIN, y, WIDTH, row.height).fill(fill);
      let x = MARGIN;
      row.cells.forEach((lines, i) => {
        write(lines, x + 6, y + 5, style);
        x += widths[i];
      });
      rule(y + row.height);
      y += row.height;
    };
    return {
      height: header.height + rows.reduce((s, r) => s + r.height, 0) + 10,
      draw: () => {
        room(header.height + (rows[0]?.height ?? 0));
        paint(header, head, C.tint);
        for (const row of rows) {
          if (y + row.height > BOTTOM) {
            newPage();
            paint(header, head, C.tint);
          }
          paint(row, cell);
        }
        y += 10;
      },
    };
  }

  header();
  title();
  metadata();

  let date = '';
  const dateStyle: Style = { size: 9.5, weight: 'semibold' };
  doc.blocks.forEach((block, i) => {
    if (block.type === 'heading') {
      const next = doc.blocks[i + 1];
      const after = doc.blocks[i + 2];
      const need = !next ? 0 : Math.min(measure(next).height, 220) + (next.type === 'text' && after ? Math.min(measure(after).height, 160) : 0);
      date = '';
      sectionHeading(block.text, need);
      return;
    }
    const piece = measure(block);
    const newDate = block.type === 'event' && block.date !== date;
    const before = y;
    room(Math.min(piece.height + (newDate ? 22 : 0), BOTTOM - CONTINUED_TOP));
    if (block.type === 'event' && (newDate || y < before)) {
      y += 2;
      single(newDate ? block.date : `${block.date} (continued)`, MARGIN, y, dateStyle);
      y += 20;
      date = block.date;
    }
    piece.draw();
  });

  const range = pdf.bufferedPageRange();
  for (let page = 0; page < range.count; page += 1) {
    pdf.switchToPage(page);
    if (page > 0) {
      pdf.image(assets.logo, MARGIN, 30, { width: 82, height: 82 * LOGO_RATIO });
      single(`${doc.title}  |  ${doc.project.projectKey}`, PAGE.width - MARGIN, 31, small, 'right', 320);
      rule(52);
    }
    rule(PAGE.height - 42);
    const foot: Style = { size: 7.5, color: C.muted };
    single(`ArchLens for Jira  |  ${doc.project.name} (${doc.project.projectKey})`, MARGIN, PAGE.height - 35, foot, 'left', 330);
    const kind = doc.audience === 'internal' ? 'Internal document' : 'Client document';
    single(`${kind}  |  Page ${page + 1} of ${range.count}`, PAGE.width - MARGIN, PAGE.height - 35, foot, 'right');
  }

  return new Promise((resolve, reject) => {
    pdf.on('end', () => resolve({ parts, replaced, pages: range.count }));
    pdf.on('error', reject);
    pdf.end();
  });
}
