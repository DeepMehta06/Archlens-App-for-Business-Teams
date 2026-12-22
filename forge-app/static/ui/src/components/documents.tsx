/** Download-as-PDF and Print for any document model. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer } from 'lucide-react';
import { day, fileName, INTERNAL_NOTICE, type Block, type Doc } from '../../../../src/domain/document';
import { ArchLensLogo } from '@/components/brand';
import { ErrorBox } from '@/components/common';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/hooks';

export function DocumentActions({ getDoc }: { getDoc: () => Doc | Promise<Doc> }) {
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);
  const [printing, setPrinting] = useState<Doc | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  async function run(action: 'pdf' | 'print') {
    setBusy(action);
    setError('');
    setNote('');
    try {
      const doc = await getDoc();
      if (action === 'print') {
        setPrinting(doc);
        return;
      }
      const { buildPdf } = await import('@/lib/pdf');
      const { blob, name, replaced } = await buildPdf(doc);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      setNote(replaced ? `Saved ${name}. Some characters have no font in the PDF and show as ?; Print keeps them.` : `Saved ${name}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Button size="xs" variant="outline" disabled={!!busy} onClick={() => run('pdf')}>
        <Download /> {busy === 'pdf' ? 'Preparing…' : 'Download PDF'}
      </Button>
      <Button size="xs" variant="outline" disabled={!!busy || !!printing} onClick={() => run('print')}>
        <Printer /> Print
      </Button>
      <span className={note ? 'w-full text-right text-xs text-muted-foreground' : 'sr-only'} role="status">{note}</span>
      {error && <div className="w-full"><ErrorBox error={error} /></div>}
      {printing && <PrintSheet doc={printing} onDone={() => setPrinting(null)} />}
    </>
  );
}

function PrintSheet({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  useEffect(() => {
    const title = document.title;
    document.title = fileName(doc).replace(/\.pdf$/, '');
    window.addEventListener('afterprint', onDone, { once: true });
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', onDone);
      document.title = title;
    };
  }, [doc]);

  return createPortal(
    <article className="print-sheet">
      <header className="print-head">
        <div>
          <ArchLensLogo className="print-logo" />
          <div className="print-muted">Project intelligence for Jira</div>
        </div>
        <div className="print-project">
          <strong>{doc.project.name}</strong>
          <span className="print-muted">Jira project {doc.project.projectKey}</span>
          <span className="print-muted">Generated {day(doc.generatedAt)}</span>
        </div>
      </header>
      <h1>{doc.title}</h1>
      {doc.subtitle && <p className="print-muted">{doc.subtitle}</p>}
      {doc.audience === 'internal' && <p className="print-internal">{INTERNAL_NOTICE}</p>}
      {doc.meta.length > 0 && (
        <dl>
          {doc.meta.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {doc.blocks.map((block, i) => <PrintBlock key={i} block={block} />)}
      <footer>ArchLens for Jira | {doc.project.name} ({doc.project.projectKey})</footer>
    </article>,
    document.body,
  );
}

function PrintBlock({ block: b }: { block: Block }) {
  if (b.type === 'heading') return <h2>{b.text}</h2>;
  if (b.type === 'text') return <p className={b.muted ? 'print-muted' : undefined}>{b.text}</p>;
  if (b.type === 'quote') {
    return (
      <blockquote>
        “{b.text}”{b.who && <span>{b.who}</span>}
      </blockquote>
    );
  }
  if (b.type === 'bullets') return <ul>{b.items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
  if (b.type === 'requirement') {
    return (
      <section className="print-card">
        <p><strong>{b.id}</strong> <span className="print-muted">{b.status}</span></p>
        <p>{b.statement}</p>
        {b.detail && <p className="print-muted">{b.detail}</p>}
        {b.quotes.map((q, i) => <p key={i} className="print-muted">{q.text && `“${q.text}” `}{q.who}</p>)}
        {b.note && <p className="print-muted">{b.note}</p>}
      </section>
    );
  }
  if (b.type === 'panel') return <section className="print-card">{b.title && <p className="print-muted">{b.title}</p>}<p>{b.text}</p></section>;
  if (b.type === 'progress') return <p>Current level {b.current}, target level {b.target}. {b.percent}% of steps done.</p>;
  if (b.type === 'step') {
    return (
      <section className="print-card">
        <p><strong>{b.number}. {b.title}</strong></p>
        <p className="print-muted">{[b.kind, b.minutes === undefined ? '' : `${b.minutes} minutes`, b.done ? 'Completed' : 'Not started'].filter(Boolean).join(' · ')}</p>
        {b.description && <p>{b.description}</p>}
      </section>
    );
  }
  if (b.type === 'record') {
    return (
      <section className="print-card">
        <p><strong>{b.title}</strong> <span className="print-muted">{b.badge.text}</span></p>
        {b.fields.map(([k, v]) => <p key={k}><span className="print-muted">{k}: </span>{v}</p>)}
        {b.quote && <p>“{b.quote.text}” <span className="print-muted">{b.quote.who}</span></p>}
      </section>
    );
  }
  if (b.type === 'event') return <p><span className="print-muted">{b.date} {b.time} UTC · {b.actor}</span><br />{b.text}</p>;
  if (b.type === 'signoff') {
    return (
      <section className="print-card">
        {b.lines.map((l) => <p key={l}>{l}: ______________________________</p>)}
      </section>
    );
  }
  return (
    <table>
      <thead>
        <tr>{b.columns.map((c, i) => <th key={i}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {b.rows.map((row, i) => (
          <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
