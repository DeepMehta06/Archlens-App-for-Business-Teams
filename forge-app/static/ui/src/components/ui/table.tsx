import * as React from 'react';
import { cn } from '@/lib/utils';

/** shadcn/ui table primitives, styled by the .data-table rules in index.css. */
export function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="table-wrap">
      <table data-slot="table" className={cn('data-table', className)} {...props} />
    </div>
  );
}
export const TableHeader = (props: React.ComponentProps<'thead'>) => <thead data-slot="table-header" {...props} />;
export const TableBody = (props: React.ComponentProps<'tbody'>) => <tbody data-slot="table-body" {...props} />;
export const TableRow = (props: React.ComponentProps<'tr'>) => <tr data-slot="table-row" {...props} />;
export const TableHead = (props: React.ComponentProps<'th'>) => <th data-slot="table-head" {...props} />;
export const TableCell = (props: React.ComponentProps<'td'>) => <td data-slot="table-cell" {...props} />;
