import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Activity as ActivityIcon, BarChart3, BookOpenCheck, ClipboardCheck, FileSearch, Gauge, LayoutDashboard, PanelLeftClose, PanelLeftOpen, RefreshCw, Settings as SettingsIcon, ShieldCheck, SquareKanban, Target, UsersRound } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Loading } from '@/components/common';
import { ArchLensLogo, ArchLensMark } from '@/components/brand';
import { api, isLocal, localContext, setLocalAccount } from '@/lib/api';
import { AppContext, useAnalysisView, type Intent } from '@/lib/analysis';
import { when } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { usePageEnter, useSmoothScroll } from '@/lib/motion';
import { Analysis } from '@/tabs/Analysis';
import { Impact } from '@/tabs/Impact';
import { Activity, Settings, WorkItems } from '@/tabs/Misc';
import { Overview } from '@/tabs/Overview';
import { ConnectScreen } from '@/components/connect';
import { Scope } from '@/tabs/Scope';
import { Simulator } from '@/tabs/Simulator';
import { Team } from '@/tabs/Team';
import { Analytics } from '@/tabs/Analytics';
import { Assessments } from '@/tabs/Assessments';
import { Learning } from '@/tabs/Learning';

const GROUPS = ['Project', 'People and capabilities', 'Jira workspace', 'System'] as const;
type NavItem = { id: string; label: string; shortLabel: string; icon: ComponentType<{ className?: string }>; group: (typeof GROUPS)[number] };

const TABS: NavItem[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard, group: 'Project' },
  { id: 'scope', label: 'Scope baseline', shortLabel: 'Scope', icon: ShieldCheck, group: 'Project' },
  { id: 'analysis', label: 'Change analysis', shortLabel: 'Analysis', icon: FileSearch, group: 'Project' },
  { id: 'impact', label: 'Delivery impact', shortLabel: 'Impact', icon: Target, group: 'Project' },
  { id: 'simulator', label: 'What-if simulator', shortLabel: 'Simulator', icon: Gauge, group: 'Project' },
  { id: 'team', label: 'Team capabilities', shortLabel: 'Team', icon: UsersRound, group: 'People and capabilities' },
  { id: 'analytics', label: 'Team analytics', shortLabel: 'Analytics', icon: BarChart3, group: 'People and capabilities' },
  { id: 'assessments', label: 'Assessments', shortLabel: 'Assess', icon: ClipboardCheck, group: 'People and capabilities' },
  { id: 'learning', label: 'Learning plans', shortLabel: 'Learning', icon: BookOpenCheck, group: 'People and capabilities' },
  { id: 'work', label: 'Jira work items', shortLabel: 'Work', icon: SquareKanban, group: 'Jira workspace' },
  { id: 'activity', label: 'Activity history', shortLabel: 'Activity', icon: ActivityIcon, group: 'Jira workspace' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon, group: 'System' },
];

const COLLAPSE_KEY = 'archlens.sidebar';

export default function App() {
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    return TABS.some((item) => item.id === requested) ? requested! : 'overview';
  });
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [account, setAccount] = useState('');
  const [epoch, setEpoch] = useState(0);
  const [intent, setIntent] = useState<Intent | null>(null);
  const overview = useAsync(() => api('overview'), [epoch]);
  const { view, error: viewError, loading: viewLoading, setView, reload } = useAnalysisView(analysisId);
  const latestId: string | undefined = overview.data?.latestAnalysis?.record.id;
  useEffect(() => {
    if (latestId) setAnalysisId((current) => current ?? latestId);
  }, [latestId]);
  const data = overview.data;
  const readAt = useMemo(() => new Date().toISOString(), [data]);
  const canvas = usePageEnter(tab);
  useSmoothScroll();

  useEffect(() => {
    void localContext().then((c) => {
      if (c) { setUsers(c.users); setAccount(c.users[0]?.accountId ?? ''); setLocalAccount(c.users[0]?.accountId ?? ''); }
    });
  }, []);
  useEffect(() => { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const ctx = useMemo(() => ({ project: data?.connected ? { name: data.project.name, projectKey: data.project.projectKey } : null, analysisId, setAnalysisId, view, viewError, viewLoading, setView, reloadView: reload, goTab: setTab, refreshOverview: overview.reload, intent, setIntent }), [intent, analysisId, view, viewError, viewLoading, setView, reload, overview.reload, data]);
  const active = TABS.find((item) => item.id === tab) ?? TABS[0];
  const affectedKeys = useMemo(() => new Set<string>((view?.outputs?.impact.changes ?? []).flatMap((c) => c.affectedIssues.map((i) => i.key))), [view]);

  if (overview.loading && !data) return <main className="centered"><div><div className="mb-5 flex justify-center"><ArchLensLogo className="h-auto w-48" /></div><Loading rows={4} /></div></main>;
  if (overview.error && !data) return <ConnectScreen loadError={overview.error} onConnected={overview.reload} />;
  if (!data) return null;

  if (!data.connected) return <ConnectScreen jiraProject={data.jiraProject} onConnected={() => setEpoch((n) => n + 1)} />;

  const latestVersion: number | null = data.scope.available && data.scope.latestBaseline ? data.scope.latestBaseline.version : (data.project.baselines.at(-1)?.version ?? null);
  const jiraOk = data.jira.available;

  return (
    <AppContext.Provider value={ctx}>
      <Tabs value={tab} onValueChange={setTab} className="shell" data-collapsed={collapsed}>
        <aside className="sidebar">
          <div className="sidebar-brand">
            {!collapsed && <ArchLensLogo />}
            <button type="button" className="icon-button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} title={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed((c) => !c)}>
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          </div>
          <TabsList className="nav-list" aria-label="ArchLens navigation">
            {GROUPS.map((group) => (
              <div className="nav-group" key={group}>
                <span className="nav-group-label">{group}</span>
                {TABS.filter((item) => item.group === group).map((item) => { const Icon = item.icon; return <TabsTrigger key={item.id} value={item.id} className="nav-item" aria-label={item.label} title={collapsed ? item.label : undefined}><Icon /><span>{item.label}</span></TabsTrigger>; })}
              </div>
            ))}
          </TabsList>
          <div className="sidebar-foot" title="Quotes are checked against the source in code.">
            {collapsed ? <ArchLensMark className="size-5" /> : <><ShieldCheck className="size-4" /> Quotes checked against source</>}
          </div>
        </aside>

        <section className="workspace">
          <header className="topbar">
            <div>
              <h1>{active.label}</h1>
              <p>{data.project.name} · Jira project {data.project.projectKey}</p>
            </div>
            <div className="topbar-actions">
              <span className="sync"><i data-ok={jiraOk} />{jiraOk ? 'Jira connected' : 'Jira not reachable'}</span>
              <span className="sync">Updated {when(readAt)}</span>
              <button type="button" className="icon-button" aria-label="Refresh project data" title="Refresh project data" onClick={() => void overview.reload()}>
                <RefreshCw className={`size-4 ${overview.loading ? 'animate-spin' : ''}`} />
              </button>
              {isLocal && <div className="flex items-center gap-2"><Badge variant="caution">Local mock</Badge><select className="field" value={account} aria-label="Signed in as" onChange={(e) => { setAccount(e.target.value); setLocalAccount(e.target.value); setEpoch((n) => n + 1); }}>{users.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}</select></div>}
            </div>
          </header>

          <div className="mobile-nav-wrap"><TabsList className="mobile-nav" aria-label="ArchLens navigation">{TABS.map((item) => { const Icon = item.icon; return <TabsTrigger key={item.id} value={item.id}><Icon className="size-4" />{item.shortLabel}</TabsTrigger>; })}</TabsList></div>
          <main className="content">
            <div key={tab} ref={canvas}>
              <TabsContent value="overview"><Overview data={data} /></TabsContent><TabsContent value="scope"><Scope project={data.project} onChanged={overview.reload} /></TabsContent><TabsContent value="analysis"><Analysis baselineVersion={latestVersion} /></TabsContent><TabsContent value="team"><Team /></TabsContent><TabsContent value="analytics"><Analytics /></TabsContent><TabsContent value="assessments"><Assessments /></TabsContent><TabsContent value="learning"><Learning /></TabsContent><TabsContent value="impact"><Impact /></TabsContent><TabsContent value="simulator"><Simulator /></TabsContent><TabsContent value="work"><WorkItems affectedKeys={affectedKeys} /></TabsContent><TabsContent value="activity"><Activity /></TabsContent><TabsContent value="settings"><Settings project={data.project} /></TabsContent>
            </div>
          </main>
        </section>
      </Tabs>
    </AppContext.Provider>
  );
}
