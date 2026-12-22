/** Searchable, sortable, paginated table. Callers keep their own filters in `toolbar`. */
import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface Column<T> {
  id: string;
  label: string;
  cell: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
}

export function DataTable<T>({ rows, columns, rowKey, search, searchLabel = 'Search', toolbar, pageSize = 12, rowClass, onRow, emptyText = 'Nothing matches these filters.' }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  search?: (row: T) => string;
  searchLabel?: string;
  toolbar?: ReactNode;
  pageSize?: number;
  rowClass?: (row: T) => string | undefined;
  onRow?: (row: T) => void;
  emptyText?: string;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ id: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const needle = query.trim().toLowerCase();
  let shown = needle && search ? rows.filter((r) => search(r).toLowerCase().includes(needle)) : rows;
  const by = sort && columns.find((c) => c.id === sort.id)?.sort;
  if (sort && by) shown = [...shown].sort((a, b) => sort.dir * (by(a) < by(b) ? -1 : by(a) > by(b) ? 1 : 0));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = shown.slice(current * pageSize, (current + 1) * pageSize);

  return (
    <div>
      {(search || toolbar) && (
        <div className="toolbar">
          {search && <input type="search" className="field w-60 max-w-full" value={query} placeholder={searchLabel} aria-label={searchLabel} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />}
          {toolbar}
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((c) => {
              const dir = sort?.id === c.id ? sort.dir : 0;
              const Icon = dir === 1 ? ArrowUp : dir === -1 ? ArrowDown : ArrowUpDown;
              return (
                <TableHead key={c.id} className={c.className} aria-sort={dir === 1 ? 'ascending' : dir === -1 ? 'descending' : undefined}>
                  {c.sort ? (
                    <button type="button" onClick={() => setSort({ id: c.id, dir: dir === 1 ? -1 : 1 })}>
                      {c.label} <Icon className="size-3" />
                    </button>
                  ) : (
                    c.label
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {slice.map((row) => (
            <TableRow key={rowKey(row)} className={rowClass?.(row)} onClick={onRow ? () => onRow(row) : undefined} style={onRow ? { cursor: 'pointer' } : undefined}>
              {columns.map((c) => <TableCell key={c.id} className={c.className}>{c.cell(row)}</TableCell>)}
            </TableRow>
          ))}
          {slice.length === 0 && (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-muted-foreground">{emptyText}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <span>{current * pageSize + 1}–{current * pageSize + slice.length} of {shown.length}</span>
          <Button size="xs" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
          <Button size="xs" variant="outline" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
