/** The first screen: what ArchLens does on one side, connecting this Jira project on the other. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Check, CircleAlert, LoaderCircle } from 'lucide-react';
import { ArchLensLogo } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, ApiException, type ApiError } from '@/lib/api';

interface Failure {
  title: string;
  message: string;
  retry: boolean;
  code: string;
}

/** Turns an error code into what happened and what to do next. Server messages are never shown raw. */
function explain({ code }: ApiError): Failure {
  const known = (title: string, message: string, retry = true): Failure => ({ title, message, retry, code });
  if (/invalid_token/.test(code)) return known('Connection could not be verified', 'ArchLens could not validate this request from Jira. Reload the Jira page and connect again. If it keeps happening, ask whoever set up ArchLens to check the app configuration.');
  if (/expired/.test(code)) return known('This request expired', 'The request from Jira took too long to arrive. Connect again.');
  if (/missing_token/.test(code)) return known('Jira sent no sign-in proof', 'The request reached ArchLens without a Jira token. Reload the Jira page and connect again.');
  if (code === 'network' || /unreachable/.test(code)) return known('ArchLens could not be reached', 'Check your connection, then try again. The ArchLens service may also be offline.');
  if (/forbidden|unauthorized/.test(code)) return known('You do not have access', 'Ask a Jira project administrator to give you access to this project, or to connect it for you.', false);
  if (code === 'no_context') return known('No Jira project found', 'Open ArchLens from inside a Jira project, then connect.', false);
  if (/not_found/.test(code)) return known('This project could not be found', 'Check that the project still exists in Jira and that you can open it.', false);
  return known('Something went wrong on our side', 'The project was not connected. Try again in a moment.');
}

const NODES = [
  { id: 'chat', label: 'Client messages', x: 92, y: 70 },
  { id: 'scope', label: 'Approved scope', x: 410, y: 52 },
  { id: 'change', label: 'Change requests', x: 448, y: 232 },
  { id: 'jira', label: 'Jira issues', x: 316, y: 330 },
  { id: 'team', label: 'Team skills', x: 78, y: 268 },
];
const HUB = { x: 252, y: 188 };
const MINOR: Array<[number, number]> = [[180, 36], [318, 118], [478, 134], [196, 310], [40, 172], [390, 292], [168, 134]];
const LINKS: Array<[[number, number], [number, number]]> = [
  [[92, 70], [180, 36]], [[180, 36], [410, 52]], [[410, 52], [478, 134]], [[478, 134], [448, 232]], [[448, 232], [390, 292]],
  [[390, 292], [316, 330]], [[316, 330], [196, 310]], [[196, 310], [78, 268]], [[78, 268], [40, 172]], [[40, 172], [92, 70]],
  [[92, 70], [168, 134]], [[318, 118], [410, 52]], [[318, 118], [478, 134]], [[168, 134], [78, 268]],
];

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Network() {
  const still = prefersStill();
  return (
    <svg className="net" viewBox="0 0 520 372" aria-hidden="true">
      {[62, 118, 176].map((r) => <circle key={r} className="net-ring" cx={HUB.x} cy={HUB.y} r={r} />)}
      {LINKS.map(([a, b], i) => <line key={i} className="net-web" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
      {NODES.map((n, i) => (
        <g key={n.id}>
          <path id={`net-${n.id}`} className="net-spoke" d={`M${n.x} ${n.y}L${HUB.x} ${HUB.y}`} />
          {!still && (
            <circle className={i === 2 ? 'net-pulse net-copper' : 'net-pulse'} r="3.2">
              <animateMotion dur={`${5.5 + i * 0.7}s`} begin={`${i * 0.9}s`} repeatCount="indefinite"><mpath href={`#net-${n.id}`} /></animateMotion>
            </circle>
          )}
        </g>
      ))}
      {MINOR.map(([x, y], i) => <circle key={i} className="net-minor" cx={x} cy={y} r="3" style={{ animationDelay: `${i * -1.3}s` }} />)}
      {NODES.map((n) => (
        <g key={n.id} className="net-node">
          <circle className="net-halo" cx={n.x} cy={n.y} r="12" />
          <circle className={n.id === 'change' ? 'net-dot net-copper' : 'net-dot'} cx={n.x} cy={n.y} r="5" />
          <text x={n.x} y={n.y + (n.y > HUB.y ? 27 : -19)} textAnchor="middle">{n.label}</text>
        </g>
      ))}
      <circle className="net-hub" cx={HUB.x} cy={HUB.y} r="34" />
      <path className="net-mark" d={`M${HUB.x - 14} ${HUB.y + 10}L${HUB.x} ${HUB.y - 13}L${HUB.x + 14} ${HUB.y + 10}Z`} />
      <circle className="net-core" cx={HUB.x} cy={HUB.y + 2} r="3.6" />
    </svg>
  );
}

interface Props {
  jiraProject?: { key: string; name: string };
  onConnected: () => void;
  loadError?: ApiError;
}

export function ConnectScreen({ jiraProject, onConnected, loadError }: Props) {
  const [myName, setMyName] = useState('');
  const [phase, setPhase] = useState<'ready' | 'connecting' | 'connected'>('ready');
  const [failure, setFailure] = useState<Failure | null>(null);
  const root = useRef<HTMLElement>(null);
  const inFlight = useRef(false);
  const shown = failure ?? (loadError ? explain(loadError) : null);

  useGSAP(
    () => {
      if (prefersStill()) return;
      gsap.from('[data-enter]', { autoAlpha: 0, y: 14, duration: 0.55, ease: 'power3.out', stagger: 0.07, clearProps: 'all' });
      gsap.from('.net', { autoAlpha: 0, scale: 0.97, transformOrigin: '50% 50%', duration: 0.9, delay: 0.15, ease: 'power2.out', clearProps: 'all' });
    },
    { scope: root },
  );

  useEffect(() => {
    if (phase !== 'connected') return;
    const timer = setTimeout(onConnected, 2200);
    return () => clearTimeout(timer);
  }, [phase]);

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase('connecting');
    setFailure(null);
    try {
      await api('connectProject', myName.trim() ? { myName: myName.trim() } : {});
      setPhase('connected');
    } catch (err) {
      setFailure(explain(err instanceof ApiException ? err.error : { code: 'internal', message: '' }));
      setPhase('ready');
    } finally {
      inFlight.current = false;
    }
  }

  const project = jiraProject ? `${jiraProject.name} (${jiraProject.key})` : 'this project';
  const alert = shown && (
    <div className="connect-alert" role="alert">
      <CircleAlert aria-hidden="true" />
      <div>
        <strong>{shown.title}</strong>
        <p>{shown.message}</p>
        <small>Reference: {shown.code}</small>
      </div>
    </div>
  );

  return (
    <main className="connect" ref={root}>
      <section className="connect-story">
        <div data-enter><ArchLensLogo className="h-auto w-44" /></div>
        <div className="connect-copy">
          <h1 data-enter>Turn project conversations into confident decisions.</h1>
          <p data-enter>Connect your Jira project and ArchLens keeps an evidence-backed record of scope, changes, team capability and delivery impact.</p>
        </div>
        <Network />
        <p className="connect-jira" data-enter>Works inside Jira, on the projects you already run.</p>
      </section>

      <section className="connect-side">
        <div className="connect-panel" data-enter>
          {!jiraProject ? (
            <>
              <h2>ArchLens could not load</h2>
              {alert}
              {shown?.retry && <Button size="lg" className="w-full" onClick={onConnected}>Try again</Button>}
            </>
          ) : phase === 'connected' ? (
            <div role="status" className="connect-done">
              <span className="connect-tick"><Check aria-hidden="true" /></span>
              <h2>{project} is connected</h2>
              <p>Next, add what your client has already agreed to. That becomes the baseline every new request is checked against.</p>
              <Button size="lg" className="w-full" onClick={onConnected}>Open the project</Button>
            </div>
          ) : (
            <form onSubmit={connect}>
              <h2>Connect {project} to ArchLens</h2>
              <p>ArchLens reads this project to link its records to your Jira issues. Nothing is written to Jira until you approve a decision.</p>
              <div className="space-y-1.5">
                <Label htmlFor="my-name">Your name as it appears in chat exports <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Input id="my-name" className="h-10" value={myName} maxLength={120} autoComplete="name" disabled={phase === 'connecting'} onChange={(e) => setMyName(e.target.value)} placeholder="e.g. Riya" aria-describedby="my-name-help" />
                <p id="my-name-help" className="connect-help">Used to tell your messages apart from the client's in a chat thread.</p>
              </div>
              {alert}
              {(!shown || shown.retry) && (
                <Button type="submit" size="lg" className="w-full" disabled={phase === 'connecting'}>
                  {phase === 'connecting' ? <><LoaderCircle className="animate-spin" aria-hidden="true" /> Connecting to Jira project…</> : failure ? 'Try again' : 'Connect project'}
                </Button>
              )}
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
