import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Activity as ActivityIcon, BarChart3, Blocks, BookOpenCheck, Bot, ChevronRight, ClipboardCheck, FileSearch, Gauge, GitPullRequestArrow, LayoutDashboard, Settings as SettingsIcon, ShieldCheck, Sparkles, Target, UsersRound } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ErrorBox, Loading } from '@/components/common';
import { ArchLensMark } from '@/components/brand';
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

type NavItem = { id: string; label: string; shortLabel: string; icon: ComponentType<{ className?: string }>; group: 'Intelligence' | 'Team' | 'Workspace' };

const TABS: NavItem[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard, group: 'Intelligence' },
  { id: 'scope', label: 'Scope baseline', shortLabel: 'Scope', icon: ShieldCheck, group: 'Intelligence' },
  { id: 'analysis', label: 'Change analysis', shortLabel: 'Analysis', icon: FileSearch, group: 'Intelligence' },
  { id: 'impact', label: 'Delivery impact', shortLabel: 'Impact', icon: Target, group: 'Intelligence' },
  { id: 'simulator', label: 'What-if simulator', shortLabel: 'Simulator', icon: Gauge, group: 'Intelligence' },
  { id: 'team', label: 'Team capabilities', shortLabel: 'Team', icon: UsersRound, group: 'Team' },
  { id: 'analytics', label: 'Team analytics', shortLabel: 'Analytics', icon: BarChart3, group: 'Team' },
  { id: 'assessments', label: 'Assessments', shortLabel: 'Assess', icon: ClipboardCheck, group: 'Team' },
  { id: 'learning', label: 'Close the gap', shortLabel: 'Learning', icon: BookOpenCheck, group: 'Team' },
  { id: 'work', label: 'Jira work items', shortLabel: 'Work', icon: GitPullRequestArrow, group: 'Workspace' },
  { id: 'activity', label: 'Activity & history', shortLabel: 'Activity', icon: ActivityIcon, group: 'Workspace' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon, group: 'Workspace' },
];

export default function App() {
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    return TABS.some((item) => item.id === requested) ? requested! : 'overview';
  });
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [account, setAccount] = useState('');
  const [epoch, setEpoch] = useState(0);
  const [intent, setIntent] = useState<Intent | null>(null);
  const overview = useAsync(() => api('overview'), [epoch]);
  const { view, error: viewError, loading: viewLoading, setView, reload } = useAnalysisView(analysisId);

  useEffect(() => {
    void localContext().then((c) => {
      if (c) { setUsers(c.users); setAccount(c.users[0]?.accountId ?? ''); setLocalAccount(c.users[0]?.accountId ?? ''); }
    });
  }, []);

  const ctx = useMemo(() => ({ analysisId, setAnalysisId, view, viewError, viewLoading, setView, reloadView: reload, goTab: setTab, refreshOverview: overview.reload, intent, setIntent }), [intent, analysisId, view, viewError, viewLoading, setView, reload, overview.reload]);
  const data = overview.data;
  const active = TABS.find((item) => item.id === tab) ?? TABS[0];
  const affectedKeys = useMemo(() => new Set<string>((view?.outputs?.impact.changes ?? []).flatMap((c) => c.affectedIssues.map((i) => i.key))), [view]);

  if (overview.loading && !data) return <main className="app-loading"><div className="loading-brand"><ArchLensMark className="size-14" /><span>Focusing your project intelligence…</span></div><Loading rows={4} /></main>;
  if (overview.error && !data) return <main className="app-loading"><ErrorBox error={overview.error} onRetry={overview.reload} /></main>;
  if (!data) return null;

  const latestVersion: number | null = data.connected && data.scope.available && data.scope.latestBaseline ? data.scope.latestBaseline.version : data.connected ? (data.project.baselines.at(-1)?.version ?? null) : null;

  return (
    <AppContext.Provider value={ctx}>
      <main className="app-shell">
        <Tabs value={tab} onValueChange={setTab} className="app-frame">
          <aside className="app-sidebar">
            <div className="brand-lockup"><div className="brand-mark"><ArchLensMark className="size-10" /></div><div><div className="brand-name">ArchLens</div><div className="brand-caption">Project intelligence</div></div></div>
            {data.connected && (
              <TabsList className="nav-list" aria-label="ArchLens navigation">
                {(['Intelligence', 'Team', 'Workspace'] as const).map((group) => (
                  <div className="nav-group" key={group}>
                    <div className="nav-group-label">{group}</div>
                    {TABS.filter((item) => item.group === group).map((item) => { const Icon = item.icon; return <TabsTrigger key={item.id} value={item.id} className="nav-item" aria-label={item.label} title={item.label}><Icon className="nav-icon" /><span>{item.label}</span><ChevronRight className="nav-arrow" /></TabsTrigger>; })}
                  </div>
                ))}
              </TabsList>
            )}
            <div className="sidebar-footer"><div className="ai-status"><span className="status-orb"><span /></span><div><strong>Every claim cited</strong><small>Quotes verified in code</small></div></div><div className="jira-chip"><Blocks className="size-4" /><span>Built for Jira</span></div></div>
          </aside>

          <section className="app-workspace">
            <header className="topbar">
              <div className="topbar-title"><div className="eyebrow"><Sparkles className="size-3.5" /> Live project workspace</div><h1>{data.connected ? active.label : 'Connect your project'}</h1><p>{data.connected ? data.project.name : 'Turn every approved decision into traceable delivery intelligence.'}</p></div>
              <div className="topbar-actions">
                {data.connected && <div className="project-pill"><span className="project-avatar">{data.project.projectKey.slice(0, 2)}</span><span><small>Jira project</small><strong>{data.project.projectKey}</strong></span></div>}
                {isLocal && <div className="local-account"><Badge variant="caution">Local mock</Badge><select value={account} aria-label="Signed in as" onChange={(e) => { setAccount(e.target.value); setLocalAccount(e.target.value); setEpoch((n) => n + 1); }}>{users.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}</select></div>}
              </div>
            </header>

            {data.connected && <div className="mobile-nav-wrap"><TabsList className="mobile-nav">{TABS.map((item) => { const Icon = item.icon; return <TabsTrigger key={item.id} value={item.id}><Icon />{item.shortLabel}</TabsTrigger>; })}</TabsList></div>}
            <div className="content-stage">
              {!data.connected ? <div className="connect-stage"><div className="connect-orbit" aria-hidden="true"><Bot /><i /><i /></div><ConnectCard jiraProject={data.jiraProject} onConnected={() => setEpoch((n) => n + 1)} /></div> : (
                <div className="tab-canvas" key={tab}>
                  <TabsContent value="overview"><Overview data={data} /></TabsContent><TabsContent value="scope"><Scope project={data.project} onChanged={overview.reload} /></TabsContent><TabsContent value="analysis"><Analysis baselineVersion={latestVersion} /></TabsContent><TabsContent value="team"><Team /></TabsContent><TabsContent value="analytics"><Analytics /></TabsContent><TabsContent value="assessments"><Assessments /></TabsContent><TabsContent value="learning"><Learning /></TabsContent><TabsContent value="impact"><Impact /></TabsContent><TabsContent value="simulator"><Simulator /></TabsContent><TabsContent value="work"><WorkItems affectedKeys={affectedKeys} /></TabsContent><TabsContent value="activity"><Activity /></TabsContent><TabsContent value="settings"><Settings project={data.project} /></TabsContent>
                </div>
              )}
            </div>
          </section>
        </Tabs>
      </main>
    </AppContext.Provider>
  );
}
