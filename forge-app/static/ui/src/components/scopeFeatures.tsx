import { useState } from 'react';
import { Check, Copy, ShieldAlert, Wand2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Section, Spinner } from '@/components/common';
import { api } from '@/lib/api';
import { when } from '@/lib/format';
import { errorMessage, useAsync } from '@/lib/hooks';

const VERDICT: Record<string, { label: string; variant: 'danger' | 'caution' | 'outline' }> = {
  contradicts_scope: { label: 'Contradicts approved scope', variant: 'danger' },
  new_scope: { label: 'New scope', variant: 'caution' },
  unclear: { label: 'Unclear', variant: 'outline' },
};

/** Issues the drift detector flagged when they were created. Nothing is written to Jira. */
export function ScopeAlerts() {
  const alerts = useAsync(() => api<any[]>('scopeAlerts'), []);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function dismiss(issueKey: string) {
    setBusy(issueKey);
    setError('');
    try {
      await api('dismissScopeAlert', { issueKey });
      alerts.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  const rows = (alerts.data ?? []) as any[];
  if (!alerts.loading && !alerts.error && rows.length === 0) return null; // no alerts: stay out of the way
  return (
    <Section
      title="Possible scope drift"
      hint="New Jira issues that may change the approved scope. Flagged automatically when they were created; nothing was written to Jira."
    >
      {alerts.error && <ErrorBox error={alerts.error} />}
      {error && <ErrorBox error={error} />}
      <div className="space-y-2">
        {rows.map((a) => {
          const v = VERDICT[a.verdict] ?? VERDICT.unclear;
          return (
            <div key={a.issueKey} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert className="size-4 text-muted-foreground" />
                <span className="font-mono-id text-sm font-medium">{a.issueKey}</span>
                <span className="font-medium">{a.summary}</span>
                <Badge variant={v.variant}>{v.label}</Badge>
                <span className="text-xs text-muted-foreground">baseline v{a.baselineVersion} · {when(a.createdAt)}</span>
                <Button className="ml-auto" size="sm" variant="outline" disabled={busy === a.issueKey} onClick={() => dismiss(a.issueKey)}>
                  <X className="size-3.5" /> Dismiss
                </Button>
              </div>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {a.findings.map((f: any, i: number) => (
                  <li key={i}>
                    {f.claim}
                    {f.relatedRequirements.length > 0 && <span> (touches {f.relatedRequirements.join(', ')})</span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/** A draft reply to the client for a finished analysis. The person edits and sends it. */
export function ReplyDraft({ analysisId }: { analysisId: string }) {
  const [language, setLanguage] = useState<'english' | 'hinglish'>('english');
  const [stance, setStance] = useState('');
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function generate() {
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      const r = await api('draftClientReply', { analysisId, language, stance: stance.trim() || undefined });
      setDraft(r.draft);
      setNote(r.note);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard can be blocked inside Jira; the text stays selectable
    }
  }

  return (
    <Section title="Reply to the client" hint="A draft built from the verified findings above. It contains no prices, dates or effort; you edit it and send it yourself.">
      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <div className="mb-1 text-xs text-muted-foreground">Language</div>
            <div className="flex gap-1">
              {(['english', 'hinglish'] as const).map((l) => (
                <Button key={l} size="sm" variant={language === l ? 'default' : 'outline'} onClick={() => setLanguage(l)}>
                  {l === 'english' ? 'English' : 'Hinglish'}
                </Button>
              ))}
            </div>
          </div>
          <div className="min-w-60 flex-1">
            <div className="mb-1 text-xs text-muted-foreground">Your direction (optional, not quoted to the client)</div>
            <input
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={stance}
              maxLength={500}
              placeholder="e.g. accept in milestones, payment needs written agreement"
              onChange={(e) => setStance(e.target.value)}
            />
          </div>
          <Button onClick={generate} disabled={busy}>
            {busy ? <Spinner label="Writing…" /> : <><Wand2 className="size-4" /> Draft reply</>}
          </Button>
        </div>
        {error && <ErrorBox error={error} />}
        {draft ? (
          <>
            <Textarea value={draft} rows={9} onChange={(e) => setDraft(e.target.value)} />
            <div className="flex items-center gap-3">
              <Button size="sm" variant="outline" onClick={copy}>
                {copied ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy</>}
              </Button>
              <span className="text-xs text-muted-foreground">{note}</span>
            </div>
          </>
        ) : (
          <Empty title="No draft yet">Choose a language and write a draft you can edit.</Empty>
        )}
      </div>
    </Section>
  );
}
