import { useState } from 'react';
import { ArrowRight, Link2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Empty, ErrorBox, Metric, Section, Spinner } from '@/components/common';
import { api } from '@/lib/api';
import { useApp } from '@/lib/analysis';
import { when } from '@/lib/format';
import { errorMessage } from '@/lib/hooks';

export function ConnectCard({ jiraProject, onConnected }: { jiraProject: { key: string; name: string }; onConnected: () => void }) {
  const [myName, setMyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function connect() {
    setBusy(true);
    setError('');
    try {
      await api('connectProject', myName.trim() ? { myName: myName.trim() } : {});
      onConnected();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto mt-8 max-w-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="size-5" /> Connect {jiraProject.name} ({jiraProject.key}) to ArchLens
        </CardTitle>
        <CardDescription>
          ArchLens keeps an evidence-backed record of what the client approved, compares every new request against it, and checks whether your team can deliver the change. Nothing is written to Jira until you approve a decision.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="my-name">Your name as it appears in chat exports (optional)</Label>
          <Input id="my-name" value={myName} maxLength={120} onChange={(e) => setMyName(e.target.value)} placeholder="e.g. Riya" />
          <p className="text-xs text-muted-foreground">Used to tell your own messages from the client's when reading a chat thread.</p>
        </div>
        {error && <ErrorBox error={error} />}
        <Button onClick={connect} disabled={busy}>
          {busy ? <Spinner label="Connecting…" /> : 'Connect project'}
        </Button>
      </CardContent>
    </Card>
  );
}

export function Overview({ data }: { data: any }) {
  const { goTab, setAnalysisId } = useApp();
  const latest = data.latestAnalysis;
  const impact = latest?.outputs?.impact;

  return (
    <div>
      <Section title="Where this project stands" hint={`${data.project.name} · linked to ArchLens ${data.project.archlensProjectId.slice(0, 8)} · connected ${when(data.project.connectedAt)}`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Approved requirements" value={data.scope.available ? `${data.scope.approved} / ${data.scope.total}` : 'Unavailable'} note={data.scope.available ? `${data.scope.needsReview} need review` : data.scope.error} />
          <Stat label="Frozen baseline" value={data.scope.available && data.scope.latestBaseline ? `v${data.scope.latestBaseline.version}` : 'None yet'} note={data.scope.latestBaseline ? when(data.scope.latestBaseline.createdAt) : 'Approve requirements, then freeze'} />
          <Stat label="Open Jira issues" value={data.jira.available ? `${data.jira.open} / ${data.jira.total}` : 'Unavailable'} note={data.jira.available ? 'Latest 100 issues' : data.jira.error} />
          <Stat label="Decisions waiting" value={String(data.pendingDecisions.length)} note={data.runningAnalyses ? `${data.runningAnalyses} analysis running` : 'Analyses with no decision yet'} />
        </div>
      </Section>

      {data.pendingDecisions.length > 0 && (
        <Section title="Waiting for your decision">
          <div className="space-y-2">
            {data.pendingDecisions.map((p: any) => (
              <button
                key={p.id}
                className="flex w-full items-center justify-between rounded-lg border bg-card p-3 text-left hover:bg-accent"
                onClick={() => {
                  setAnalysisId(p.id);
                  goTab('simulator');
                }}
              >
                <span>
                  <span className="font-medium">{p.label ?? 'Change request'}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{when(p.createdAt)}</span>
                </span>
                <span className="flex items-center gap-1 text-sm text-primary">
                  Review plans <ArrowRight className="size-4" />
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Latest change analysis" actions={<Button size="sm" variant="outline" onClick={() => goTab('analysis')}>Open Change Analysis</Button>}>
        {latest && impact ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric label="New requirements" v={impact.scope.added} />
            <Metric label="Modified requirements" v={impact.scope.modified} />
            <Metric label="Skill gaps" v={impact.skills.gaps} />
            <Metric label="Affected Jira issues" v={impact.jira.affectedIssues} />
          </div>
        ) : (
          <Empty title="No analysis yet">Freeze a baseline, then paste a new client request on the Change Analysis tab to see what changes.</Empty>
        )}
      </Section>

      <Section title="Recent activity">
        {data.activity.length === 0 ? (
          <Empty title="Nothing has happened yet" />
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.activity.map((a: any, i: number) => (
              <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>{a.message}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{when(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <p className="text-xs text-muted-foreground">
        Every figure carries a <Badge variant="outline">Measured</Badge> / <Badge variant="outline">Calculated</Badge> / <Badge variant="outline">Assumption</Badge> / <Badge variant="outline">Unknown</Badge> label. Hover a label to see where it came from.
      </p>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {note && <div className="mt-0.5 truncate text-xs text-muted-foreground" title={note}>{note}</div>}
    </div>
  );
}
