import type { ComponentType, ReactNode } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import type { Valued, ValueKind } from '../../../../src/domain/provenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyArt } from '@/components/art';
import { AnimatedValue } from '@/components/motion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { valueText } from '@/lib/format';
import type { ApiError } from '@/lib/api';

const KIND: Record<ValueKind, { label: string; variant: 'verified' | 'info' | 'caution' | 'outline'; help: string }> = {
  measured: { label: 'Measured', variant: 'verified', help: 'Read directly from Jira, ArchLens or AdiVirtus.' },
  calculated: { label: 'Calculated', variant: 'info', help: 'Derived by a documented rule from measured values.' },
  assumption: { label: 'Assumption', variant: 'caution', help: 'Entered by a person in this app. Not measured.' },
  unknown: { label: 'Unknown', variant: 'outline', help: 'Not enough data. ArchLens never invents a number.' },
};

export function ProvChip({ v }: { v: Valued<unknown> }) {
  const k = KIND[v.kind];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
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

export type Tone = 'violet' | 'blue' | 'cyan' | 'amber' | 'coral' | 'mint' | 'pink' | 'error';

/** A coloured metric tile. The icon chip and tone come from the caller; the provenance chip is always shown. */
export function Metric({ label, v, suffix, format, tone = 'violet', icon: Icon }: { label: string; v: Valued<any>; suffix?: string; format?: (v: Valued<any>) => string; tone?: Tone; icon?: ComponentType<{ className?: string }> }) {
  const text = format ? format(v) : valueText(v, suffix);
  return (
    <div className="tile" data-tone={tone}>
      <div className="tile-head">
        <span className="tile-label" title={label}>{label}</span>
        {Icon && <span className="tile-chip"><Icon /></span>}
      </div>
      <div className={`tile-value ${v.value === null ? 'is-muted' : ''}`}><AnimatedValue text={text} /></div>
      <div className="tile-foot"><ProvChip v={v} /></div>
    </div>
  );
}

export function Section({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty-state flex flex-col items-center rounded-lg border border-dashed p-8 text-center">
      <EmptyArt />
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: ApiError | string; onRetry?: () => void }) {
  const message = typeof error === 'string' ? error : error.message;
  return (
    <div className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-danger" role="alert">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="flex-1 text-sm">{message}</div>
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
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </span>
  );
}

export function Quote({ children, who }: { children: ReactNode; who?: string }) {
  return (
    <blockquote className="border-l-2 border-primary/50 bg-muted/50 px-3 py-1.5 text-sm italic">
      “{children}”{who && <span className="ml-2 not-italic text-xs text-muted-foreground">— {who}</span>}
    </blockquote>
  );
}
