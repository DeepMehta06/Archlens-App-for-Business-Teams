import { useState, type CSSProperties } from 'react';
import { ArrowRight, CircleDot, Flame, GitBranch, Link2, Lock, PenLine, Plus, RefreshCw } from 'lucide-react';
import { measured } from '../../../../src/domain/provenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Empty, ErrorBox, Metric, ProvChip, Section, Spinner } from '@/components/common';
import { ScopeAlerts } from '@/components/scopeFeatures';
import { AnimatedValue, ProgressRing } from '@/components/motion';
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

/** What a manager can act on: no tokens, ids or status codes. The raw message stays available as a tooltip. */
function plainError(message?: string | null): string {
  if (!message) return 'Not available right now.';
  if (/token|invocation/i.test(message)) return "Jira couldn't confirm this request. Reload the page, or ask an admin to reinstall the app.";
  if (/unavailable|could not be reached|HTTP 5|timed out|reach/i.test(message)) return 'ArchLens is not reachable right now.';
  return message;
}

const stagger = (i: number) => ({ '--i': i, animationDelay: `${i * 70}ms` }) as CSSProperties;
const MAX_DECISIONS = 3;

function ErrorTile({ label, message, onRetry }: { label: string; message?: string | null; onRetry: () => void }) {
  return (
    <div className="tile" data-tone="error" role="alert">
      <div className="tile-head">
        <span className="tile-label">{label}</span>
      </div>
      <div className="tile-value is-muted" title={message ?? undefined}>Can't load</div>
      <div className="tile-foot">
        <span>{plainError(message)}</span>
        <button className="retry" onClick={onRetry}><RefreshCw className="size-3.5" /> Retry</button>
      </div>
    </div>
  );
}

export function Overview({ data }: { data: any }) {
  const { goTab, setAnalysisId, refreshOverview } = useApp();
  const latest = data.latestAnalysis;
  const impact = latest?.outputs?.impact;
  const pending: any[] = data.pendingDecisions;
  const scope = data.scope;
  const jira = data.jira;
  const ratio = scope.available && scope.total > 0 ? scope.approved / scope.total : 0;
  const retry = () => void refreshOverview();

  return (
    <div className="ov">
      <div className="bento">
        <div className="hero-tile reveal" style={stagger(0)}>
          <div className="hero-kicker">
            <span className="ping" />
            {pending.length > 0 ? 'Needs your decision' : 'Nothing is waiting on you'}
          </div>
          {pending.length > 0 ? (
            <>
              <div className="hero-count">
                <strong><AnimatedValue text={String(pending.length)} /></strong>
                <span>{pending.length === 1 ? 'change request is' : 'change requests are'} waiting for a decision</span>
              </div>
              <div className="hero-list">
                {pending.slice(0, MAX_DECISIONS).map((p: any) => (
                  <button
                    key={p.id}
                    className="hero-row"
                    onClick={() => {
                      setAnalysisId(p.id);
                      goTab('simulator');
                    }}
                  >
                    <span>
                      <b>{p.label ?? 'Change request'}</b>
                      <small>{when(p.createdAt)}</small>
                    </span>
                    <span className="flex items-center gap-1 text-sm font-semibold">Review plans <ArrowRight /></span>
                  </button>
                ))}
              </div>
              {pending.length > MAX_DECISIONS && <p className="hero-note mt-2">+{pending.length - MAX_DECISIONS} more in Change analysis.</p>}
            </>
          ) : (
            <div className="hero-done">Every analysis so far has a recorded decision. Paste the next client request to compare it with the baseline.</div>
          )}
          <div className="hero-foot">
            <button className="hero-cta" onClick={() => goTab('analysis')}>
              Analyse a change <ArrowRight />
            </button>
            <span className="hero-note">{data.runningAnalyses ? `${data.runningAnalyses} analysis running` : 'Compare a client message with the signed-off scope'}</span>
          </div>
        </div>

        {scope.available ? (
          <div className="tile ring-tile reveal" data-tone="mint" style={stagger(1)}>
            <div className="pring-wrap">
              <ProgressRing value={ratio} label={`${scope.approved} of ${scope.total} requirements approved`} />
              <span className="pring-num"><AnimatedValue text={`${Math.round(ratio * 100)}%`} /></span>
            </div>
            <div>
              <div className="tile-label">Approved requirements</div>
              <div className="tile-value"><AnimatedValue text={`${scope.approved} / ${scope.total}`} /></div>
              <div className="tile-foot">
                <span>{scope.needsReview} need review</span>
                <ProvChip v={measured(scope.approved, 'ArchLens requirement ledger')} />
              </div>
            </div>
          </div>
        ) : (
          <div className="ring-tile reveal" style={stagger(1)}>
            <ErrorTile label="Approved requirements" message={scope.error} onRetry={retry} />
          </div>
        )}

        <div className="tile base-tile reveal" data-tone="violet" style={stagger(2)}>
          <div className="tile-head">
            <span className="tile-label">Frozen baseline</span>
            <span className="tile-chip"><Lock /></span>
          </div>
          <div className={`tile-value ${scope.available && scope.latestBaseline ? '' : 'is-muted'}`}>
            {scope.available && scope.latestBaseline ? `v${scope.latestBaseline.version}` : 'None yet'}
          </div>
          <div className="tile-foot">
            <span>{scope.latestBaseline ? `Frozen ${when(scope.latestBaseline.createdAt)}` : 'Approve requirements, then freeze'}</span>
            {scope.latestBaseline && <ProvChip v={measured(scope.latestBaseline.version, 'ArchLens snapshot')} />}
          </div>
        </div>
      </div>

      <Section title="Where this project stands" hint={`${data.project.name} · connected ${when(data.project.connectedAt)}`}>
        <div className="kpi-row">
          {jira.available ? (
            <Metric label="Open Jira issues" tone="blue" icon={CircleDot} v={measured(jira.open, 'Jira search')} format={() => `${jira.open} / ${jira.total}`} />
          ) : (
            <ErrorTile label="Open Jira issues" message={jira.error} onRetry={retry} />
          )}
          {impact && (
            <>
              <Metric label="New scope" tone="violet" icon={Plus} v={impact.scope.added} />
              <Metric label="Changed scope" tone="amber" icon={PenLine} v={impact.scope.modified} />
              <Metric label="Skill gaps" tone="coral" icon={Flame} v={impact.skills.gaps} />
              <Metric label="Affected Jira issues" tone="cyan" icon={GitBranch} v={impact.jira.affectedIssues} />
            </>
          )}
        </div>
      </Section>

      <ScopeAlerts />

      {!(latest && impact) && (
        <Section title="Latest change analysis" actions={<Button size="sm" variant="outline" onClick={() => goTab('analysis')}>Open Change Analysis</Button>}>
          <Empty title="No analysis yet">Freeze a baseline, then paste a new client request on the Change Analysis tab to see what changes.</Empty>
        </Section>
      )}

      <Section title="Recent activity">
        {data.activity.length === 0 ? (
          <Empty title="Nothing has happened yet" />
        ) : (
          <ul className="timeline rounded-lg border px-3 py-2">
            {data.activity.map((a: any, i: number) => (
              <li key={i}>
                <span>{a.message}</span>
                <time>{when(a.at)}</time>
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
