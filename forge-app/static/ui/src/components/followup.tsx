/** Follow-up on a recorded decision: the client's answer, and texts to copy out of the app. */
import { useState, type FormEvent } from 'react';
import { Check, ClipboardList, Copy, UserCheck } from 'lucide-react';
import type { DecisionRecord } from '../../../../src/app/records';
import type { Doc } from '../../../../src/domain/document';
import { latestConfirmation } from '../../../../src/domain/followup';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ErrorBox, Quote } from '@/components/common';
import { DocumentActions } from '@/components/documents';
import { api } from '@/lib/api';
import { waiting, when } from '@/lib/format';
import { errorMessage } from '@/lib/hooks';

/** Copies text produced on demand. Jira's iframe can block the clipboard, so the text is then shown selected. */
export function CopyButton({ label, getText }: { label: string; getText: () => string | Promise<string> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'copied'>('idle');
  const [manual, setManual] = useState('');
  const [error, setError] = useState('');

  async function copy() {
    setState('busy');
    setError('');
    setManual('');
    let text = '';
    try {
      text = await getText();
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 2000);
    } catch (err) {
      setState('idle');
      if (text) setManual(text);
      else setError(errorMessage(err));
    }
  }

  return (
    <>
      <Button size="xs" variant="outline" onClick={copy} disabled={state === 'busy'}>
        {state === 'copied' ? <><Check /> Copied</> : <><Copy /> {label}</>}
      </Button>
      <span className="sr-only" role="status">{state === 'copied' ? 'Copied to the clipboard' : ''}</span>
      {manual && (
        <div className="w-full">
          <p className="mb-1 text-xs text-muted-foreground">The browser blocked copying. The text is selected below: press Ctrl+C.</p>
          <Textarea readOnly rows={8} value={manual} aria-label={label} autoFocus onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
      {error && <div className="w-full"><ErrorBox error={error} /></div>}
    </>
  );
}

const localDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export function DecisionFollowUp({ decision, awaiting, onChanged }: { decision: DecisionRecord; awaiting: boolean; onChanged: () => unknown }) {
  const confirmation = latestConfirmation(decision);
  const [editing, setEditing] = useState(false);
  const [agreedBy, setAgreedBy] = useState('');
  const [agreedOn, setAgreedOn] = useState('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = (name: string) => `${name}-${decision.id}`;
  const receipt = () => api<{ text: string; document: Doc }>('scopeReceipt', { decisionId: decision.id });

  function open() {
    setAgreedBy(confirmation?.agreedBy ?? '');
    setAgreedOn(confirmation?.agreedOn ?? localDate());
    setWords(confirmation?.words ?? '');
    setError('');
    setEditing(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('recordClientConfirmation', { decisionId: decision.id, agreedBy, agreedOn, words });
      await onChanged();
      setEditing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {confirmation && !editing && (
        <div>
          <Quote who={`${confirmation.agreedBy}, ${confirmation.agreedOn}`}>{confirmation.words}</Quote>
          <p className="mt-1 text-xs text-muted-foreground">Typed in on {when(confirmation.recordedAt)}. ArchLens has not checked these words against a message.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {awaiting && <Badge variant="caution">Waiting on the client {waiting(decision.decidedAt)}</Badge>}
        {decision.outcome === 'approved' && !editing && (
          <Button size="xs" variant="outline" onClick={open}>
            <UserCheck /> {confirmation ? 'Correct the reply' : "Record the client's reply"}
          </Button>
        )}
        <CopyButton label="Copy scope receipt" getText={async () => (await receipt()).text} />
        <DocumentActions getDoc={async () => (await receipt()).document} />
      </div>
      {editing && (
        <form className="space-y-3 rounded-md border bg-background p-3" onSubmit={save}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={field('by')}>Who agreed</Label>
              <Input id={field('by')} required minLength={2} maxLength={120} autoFocus value={agreedBy} onChange={(e) => setAgreedBy(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={field('on')}>Date</Label>
              <Input id={field('on')} type="date" required max={localDate()} value={agreedOn} onChange={(e) => setAgreedOn(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={field('words')}>Their exact words</Label>
            <Textarea id={field('words')} required minLength={2} maxLength={2000} rows={3} value={words} onChange={(e) => setWords(e.target.value)} placeholder="Paste the message as they wrote it" />
          </div>
          {error && <ErrorBox error={error} />}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={busy}><ClipboardList /> {busy ? 'Saving…' : 'Save reply'}</Button>
            <Button size="sm" type="button" variant="outline" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
