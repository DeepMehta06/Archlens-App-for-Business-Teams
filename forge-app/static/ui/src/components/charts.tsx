/** The chart kit. Every chart takes real values from its caller and names them in text, not only in colour. */
import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const CHART = { eucalyptus: 'var(--chart-1)', copper: 'var(--chart-2)', sage: 'var(--chart-3)', amber: 'var(--chart-4)', grey: 'var(--chart-5)', success: 'var(--success)', warning: 'var(--amber)', critical: 'var(--critical)' };

export const axisProps = { axisLine: false, tickLine: false, tick: { fontSize: 11.5, fill: 'var(--text-secondary)' } } as const;
export const tooltipStyle = { border: '1px solid var(--line)', borderRadius: 8, boxShadow: 'var(--shadow-2)', background: '#fff', fontSize: 12 };

export function Panel({ title, hint, actions, children, className = '' }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`panel ${className}`}>
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          {hint && <p>{hint}</p>}
        </div>
        {actions}
      </div>
      <div className="panel-body">{children}</div>
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}><i style={{ background: i.color }} />{i.label}</span>
      ))}
    </div>
  );
}

export interface BarDatum {
  id: string;
  label: string;
  value: number | null;
  color?: string;
  note?: string;
}

/** Horizontal bars. A null value reads "Unknown" and draws nothing, so it cannot be mistaken for zero. */
export function HBars({ data, max, mark, selected, onSelect, format = String }: {
  data: BarDatum[];
  max?: number;
  mark?: number;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  format?: (value: number) => string;
}) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value ?? 0));
  return (
    <div>
      {data.map((d) => {
        const Row = onSelect ? 'button' : 'div';
        return (
          <Row
            key={d.id}
            className="bar-row"
            title={d.note}
            aria-pressed={onSelect ? selected === d.id : undefined}
            onClick={onSelect ? () => onSelect(selected === d.id ? null : d.id) : undefined}
          >
            <span className="truncate">{d.label}</span>
            <span className="bar-track">
              {d.value !== null && <i style={{ width: `${(d.value / top) * 100}%`, background: d.color ?? CHART.eucalyptus }} />}
              {mark !== undefined && <span className="bar-mark" style={{ left: `${(mark / top) * 100}%` }} />}
            </span>
            <span className="tabular text-right font-medium">{d.value === null ? <span className="font-normal text-muted-foreground">Unknown</span> : format(d.value)}</span>
          </Row>
        );
      })}
    </div>
  );
}

/** One bar split into labelled parts, for "how is this total made up". */
export function SplitBar({ parts, selected, onSelect }: { parts: Array<{ id: string; label: string; value: number; color: string }>; selected?: string | null; onSelect?: (id: string | null) => void }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div>
      <div className="bar-track" style={{ height: 14, gap: 2 }} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
        {parts.filter((p) => p.value > 0).map((p) => <i key={p.id} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {parts.map((p) => {
          const Item = onSelect ? 'button' : 'div';
          return (
            <Item key={p.id} className="bar-row" style={{ display: 'inline-flex', width: 'auto', alignItems: 'center', gap: 6 }} aria-pressed={onSelect ? selected === p.id : undefined} onClick={onSelect ? () => onSelect(selected === p.id ? null : p.id) : undefined}>
              <i className="inline-block size-2.5 rounded-sm" style={{ background: p.color }} />
              <span>{p.label}</span>
              <strong className="tabular">{p.value}</strong>
            </Item>
          );
        })}
      </div>
    </div>
  );
}

export function Columns({ data, series, height = 220, label, yMax }: {
  data: Array<Record<string, string | number | null>>;
  series: Array<{ key: string; name: string; color: string }>;
  height?: number;
  label: string;
  yMax?: number;
}) {
  return (
    <>
      <div style={{ height }} role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" {...axisProps} interval={0} />
            <YAxis allowDecimals={false} domain={[0, yMax ?? 'auto']} {...axisProps} />
            <Tooltip cursor={{ fill: 'var(--surface-subtle)' }} contentStyle={tooltipStyle} />
            {series.map((s) => (
              <Bar isAnimationActive={false} key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={38}>
                {series.length === 1 && <LabelList dataKey={s.key} position="top" style={{ fontSize: 11, fill: 'var(--graphite)' }} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
    </>
  );
}

/** Agreed scope, what was added and dropped since, and where the ledger stands now. */
export function Waterfall({ steps, height = 220 }: { steps: Array<{ name: string; delta: number; total?: boolean }>; height?: number }) {
  let running = 0;
  const data = steps.map((s) => {
    if (s.total) {
      running = s.delta;
      return { name: s.name, base: 0, size: s.delta, shown: String(s.delta), color: CHART.eucalyptus };
    }
    const from = running;
    running += s.delta;
    return { name: s.name, base: Math.min(from, running), size: Math.abs(s.delta), shown: s.delta > 0 ? `+${s.delta}` : String(s.delta), color: s.delta >= 0 ? CHART.copper : CHART.grey };
  });
  return (
    <div style={{ height }} role="img" aria-label={data.map((d) => `${d.name}: ${d.shown}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 18, right: 4, left: -20, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="name" {...axisProps} interval={0} />
          <YAxis allowDecimals={false} {...axisProps} />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar isAnimationActive={false} dataKey="size" stackId="w" maxBarSize={46} radius={[3, 3, 0, 0]}>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            <LabelList dataKey="shown" position="top" style={{ fontSize: 11.5, fill: 'var(--graphite)', fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface GraphNode {
  id: string;
  title: string;
  detail: string;
  color: string;
}

/** A three-column traceability graph. Picking a node lights up everything it connects to. */
export function TraceGraph({ columns, edges }: { columns: Array<{ label: string; nodes: GraphNode[] }>; edges: Array<[string, string]> }) {
  const [active, setActive] = useState<string | null>(null);
  const W = 240, H = 44, GAP = 10, COL = 340, TOP = 24;
  const place = new Map<string, { x: number; y: number }>();
  columns.forEach((c, i) => c.nodes.forEach((n, j) => place.set(n.id, { x: i * COL, y: TOP + j * (H + GAP) })));
  const height = TOP + Math.max(1, ...columns.map((c) => c.nodes.length)) * (H + GAP);

  const lit = new Set<string>();
  if (active) {
    lit.add(active);
    for (const forward of [true, false]) {
      let frontier = [active];
      while (frontier.length) {
        frontier = edges.filter(([a, b]) => frontier.includes(forward ? a : b)).map(([a, b]) => (forward ? b : a));
        frontier.forEach((id) => lit.add(id));
      }
    }
  }
  const picked = columns.flatMap((c) => c.nodes).find((n) => n.id === active);
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

  return (
    <div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${COL * (columns.length - 1) + W} ${height}`} style={{ minWidth: 620, width: '100%' }} role="group" aria-label={columns.map((c) => c.label).join(' to ')}>
          {columns.map((c, i) => <text key={c.label} x={i * COL} y={12} fontSize="12" fontWeight="600" fill="var(--text-secondary)">{c.label}</text>)}
          {edges.map(([a, b]) => {
            const from = place.get(a), to = place.get(b);
            if (!from || !to) return null;
            const on = active && lit.has(a) && lit.has(b);
            const x1 = from.x + W, y1 = from.y + H / 2, x2 = to.x, y2 = to.y + H / 2;
            return <path key={`${a}>${b}`} d={`M${x1} ${y1}C${x1 + 50} ${y1} ${x2 - 50} ${y2} ${x2} ${y2}`} fill="none" stroke={on ? 'var(--copper)' : 'var(--line-strong)'} strokeWidth={on ? 2 : 1.2} opacity={active && !on ? 0.25 : 1} />;
          })}
          {columns.flatMap((c) => c.nodes).map((n) => {
            const at = place.get(n.id)!;
            const toggle = () => setActive(active === n.id ? null : n.id);
            return (
              <g key={n.id} transform={`translate(${at.x} ${at.y})`} role="button" tabIndex={0} aria-pressed={active === n.id} aria-label={`${n.title}: ${n.detail}`} style={{ cursor: 'pointer' }} opacity={active && !lit.has(n.id) ? 0.35 : 1} onClick={toggle} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle())}>
                <rect width={W} height={H} rx="6" fill="#fff" stroke={active === n.id ? 'var(--copper)' : 'var(--line-strong)'} />
                <circle cx="13" cy="15" r="4" fill={n.color} />
                <text x="24" y="19" fontSize="12" fontWeight="600" fill="var(--graphite)">{clip(n.title, 32)}</text>
                <text x="13" y="35" fontSize="11" fill="var(--text-secondary)">{clip(n.detail, 40)}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">{picked ? <><strong className="text-foreground">{picked.title}.</strong> {picked.detail}</> : 'Select a box to trace what it connects to.'}</p>
    </div>
  );
}
