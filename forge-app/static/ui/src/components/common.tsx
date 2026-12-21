import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { Valued, ValueKind } from '../../../../src/domain/provenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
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

export function Metric({ label, v, suffix, format }: { label: string; v: Valued<any>; suffix?: string; format?: (v: Valued<any>) => string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className={`text-2xl font-semibold ${v.value === null ? 'text-muted-foreground' : ''}`}>{format ? format(v) : valueText(v, suffix)}</span>
        <ProvChip v={v} />
      </div>
    </div>
  );
}

export function Section({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-6">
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
    <div className="flex flex-col items-center rounded-lg border border-dashed p-8 text-center">
      <Inbox className="mb-2 size-6 text-muted-foreground" />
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
