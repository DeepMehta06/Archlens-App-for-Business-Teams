import { useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ErrorBox, Loading } from '@/components/common';
import { api, isLocal, localContext, setLocalAccount } from '@/lib/api';
import { AppContext, useAnalysisView, type Intent } from '@/lib/analysis';
import { useAsync } from '@/lib/hooks';
import { Analysis } from '@/tabs/Analysis';
import { Impact } from '@/tabs/Impact';
import { Activity, Settings, WorkItems } from '@/tabs/Misc';
import { ConnectCard, Overview } from '@/tabs/Overview';
import { Scope } from '@/tabs/Scope';
import { Simulator } from '@/tabs/Simulator';
import { Team } from '@/tabs/Team';
import { Analytics } from '@/tabs/Analytics';
import { Assessments } from '@/tabs/Assessments';
import { Learning } from '@/tabs/Learning';

const TABS: Array<[string, string]> = [
  ['overview', 'Overview'],
  ['scope', 'Scope Baseline'],
  ['analysis', 'Change Analysis'],
  ['team', 'Team Capabilities'],
  ['analytics', 'Team Analytics'],
  ['assessments', 'Assessments'],
  ['learning', 'Close the Gap'],
  ['impact', 'Delivery Impact'],
  ['simulator', 'What-If Simulator'],
  ['work', 'Jira Work Items'],
  ['activity', 'Activity & History'],
  ['settings', 'Settings'],
];

export default function App() {
  const [tab, setTab] = useState('overview');
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [account, setAccount] = useState('');
  const [epoch, setEpoch] = useState(0);
  const [intent, setIntent] = useState<Intent | null>(null);
  const overview = useAsync(() => api('overview'), [epoch]);
  const { view, error: viewError, loading: viewLoading, setView, reload } = useAnalysisView(analysisId);

  useEffect(() => {
    void localContext().then((c) => {
      if (c) {
        setUsers(c.users);
        setAccount(c.users[0]?.accountId ?? '');
        setLocalAccount(c.users[0]?.accountId ?? '');
      }
    });
  }, []);

  const ctx = useMemo(
    () => ({
      analysisId,
      setAnalysisId,
      view,
      viewError,
      viewLoading,
      setView,
      reloadView: reload,
      goTab: setTab,
      refreshOverview: overview.reload,
      intent,
      setIntent,
    }),
    [intent, analysisId, view, viewError, viewLoading, setView, reload, overview.reload],
  );

  const data = overview.data;
  const affectedKeys = useMemo(() => new Set<string>((view?.outputs?.impact.changes ?? []).flatMap((c) => c.affectedIssues.map((i) => i.key))), [view]);

  if (overview.loading && !data) return <main className="mx-auto max-w-6xl p-4"><Loading rows={4} /></main>;
  if (overview.error && !data) return <main className="mx-auto max-w-6xl p-4"><ErrorBox error={overview.error} onRetry={overview.reload} /></main>;
  if (!data) return null;

  const latestVersion: number | null = data.connected && data.scope.available && data.scope.latestBaseline ? data.scope.latestBaseline.version : data.connected ? (data.project.baselines.at(-1)?.version ?? null) : null;

  return (
    <AppContext.Provider value={ctx}>
      <main className="mx-auto max-w-6xl p-4">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold">ArchLens</h1>
            <p className="text-sm text-muted-foreground">Scope, capability and delivery intelligence for Jira</p>
          </div>
          {isLocal && (
            <div className="flex items-center gap-2 text-sm">
              <Badge variant="caution">Local mock Jira</Badge>
              <label className="flex items-center gap-1.5">
                Signed in as
                <select
                  className="h-8 rounded-md border bg-background px-2"
                  value={account}
                  onChange={(e) => {
                    setAccount(e.target.value);
                    setLocalAccount(e.target.value);
                    setEpoch((n) => n + 1);
                  }}
                >
                  {users.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}
                </select>
              </label>
            </div>
          )}
        </header>

        {!data.connected ? (
          <ConnectCard jiraProject={data.jiraProject} onConnected={() => setEpoch((n) => n + 1)} />
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <div className="overflow-x-auto">
              <TabsList className="w-max">
                {TABS.map(([id, label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
              </TabsList>
            </div>
            <div className="mt-4">
              <TabsContent value="overview"><Overview data={data} /></TabsContent>
              <TabsContent value="scope"><Scope project={data.project} onChanged={overview.reload} /></TabsContent>
              <TabsContent value="analysis"><Analysis baselineVersion={latestVersion} /></TabsContent>
              <TabsContent value="team"><Team /></TabsContent>
              <TabsContent value="analytics"><Analytics /></TabsContent>
              <TabsContent value="assessments"><Assessments /></TabsContent>
              <TabsContent value="learning"><Learning /></TabsContent>
              <TabsContent value="impact"><Impact /></TabsContent>
              <TabsContent value="simulator"><Simulator /></TabsContent>
              <TabsContent value="work"><WorkItems affectedKeys={affectedKeys} /></TabsContent>
              <TabsContent value="activity"><Activity /></TabsContent>
              <TabsContent value="settings"><Settings project={data.project} /></TabsContent>
            </div>
          </Tabs>
        )}
      </main>
    </AppContext.Provider>
  );
}
