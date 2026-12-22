import type { ComponentType, ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { Valued, ValueKind } from '../../../../src/domain/provenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { valueText } from '@/lib/format';
import type { ApiError } from '@/lib/api';

const KIND: Record<ValueKind, { label: string; variant: 'verified' | 'info' | 'caution' | 'outline'; help: string }> = {
  measured: { label: 'Measured', variant: 'verified', help: 'Read directly from Jira, ArchLens.' },
  calculated: { label: 'Calculated', variant: 'info', help: 'Derived by a documented rule from measured values.' },
  assumption: { label: 'Assumption', variant: 'caution', help: 'Entered by a person in this app. Not measured.' },
  unknown: { label: 'Unknown', variant: 'outline', help: 'Not enough data. ArchLens never invents a number.' },
};

export function ProvChip({ v }: { v: Valued<unknown> }) {
  const k = KIND[v.kind];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0}>
          <Badge variant={k.variant}>{k.label}</Badge>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm">
        <p className="font-medium">{k.help}</p>
        <p className="mt-1">Source: {v.source}</p>
        {v.note && <p className="mt-1">{v.note}</p>}
        {v.trace.length > 0 && <p className="mt-1 font-mono-id break-all">Inputs: {v.trace.join(', ')}</p>}
      </TooltipContent>
    </Tooltip>
  );
}

export type Tone = 'neutral' | 'success' | 'warning' | 'critical';

/** A row of figures that share one frame. */
export function Stats({ children }: { children: ReactNode }) {
  return <div className="stats">{children}</div>;
}

export function Stat({ label, value, note, tone = 'neutral', icon: Icon, onClick, empty }: { label: string; value: ReactNode; note?: ReactNode; tone?: Tone; icon?: ComponentType<{ className?: string }>; onClick?: () => void; empty?: boolean }) {
  const body = (
    <>
      <span className="stat-label">{Icon && <Icon />}{label}</span>
      <span className="stat-value" data-empty={empty}>{value}</span>
      {note && <span className="stat-note">{note}</span>}
    </>
  );
  return onClick ? <button type="button" className="stat" data-tone={tone} onClick={onClick}>{body}</button> : <div className="stat" data-tone={tone}>{body}</div>;
}

/** A figure with its provenance label. */
export function Metric({ label, v, suffix, format, tone, icon }: { label: string; v: Valued<any>; suffix?: string; format?: (v: Valued<any>) => string; tone?: Tone; icon?: ComponentType<{ className?: string }> }) {
  return <Stat label={label} tone={tone} icon={icon} empty={v.value === null} value={format ? format(v) : valueText(v, suffix)} note={<ProvChip v={v} />} />;
}

export function Section({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="m-0 text-base font-semibold">{title}</h2>
          {hint && <p className="m-0 max-w-3xl text-[13px] text-muted-foreground">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[10px] border border-dashed bg-surface px-6 py-7 text-center">
      <Inbox className="mb-2 size-5 text-muted-foreground" aria-hidden="true" />
      <p className="m-0 font-medium">{title}</p>
      {children && <div className="mt-1 max-w-md text-[13px] text-muted-foreground">{children}</div>}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: ApiError | string; onRetry?: () => void }) {
  const message = typeof error === 'string' ? error : error.message;
  return (
    <div className="rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-danger" role="alert">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="flex-1 text-[13px]">{message}</div>
        {onRetry && (
          <Button size="xs" variant="outline" onClick={onRetry}>
            <RefreshCw /> Retry
          </Button>
        )}
      </div>
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </span>
  );
}

export function Quote({ children, who }: { children: ReactNode; who?: string }) {
  return (
    <blockquote className="m-0 rounded-md bg-surface-subtle px-3 py-2 text-[13px]">
      “{children}”{who && <span className="mt-0.5 block text-xs text-muted-foreground">{who}</span>}
    </blockquote>
  );
}
