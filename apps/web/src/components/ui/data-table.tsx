'use client';

import * as React from 'react';
import {
  type ColumnDef,
  type FilterFn,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';
import { SearchInput } from './search-input';
import { Skeleton } from './skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

export interface ServerPaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  loading?: boolean;
  searchPlaceholder?: string;
  hideSearch?: boolean;
  toolbar?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  defaultPageSize?: number;
  serverPagination?: ServerPaginationProps;
  onRowClick?: (row: TData) => void;
}

function normalizeText(v: unknown): string {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const accentInsensitiveFilter: FilterFn<any> = (row, columnId, filterValue) => // eslint-disable-line @typescript-eslint/no-explicit-any
  normalizeText(row.getValue(columnId)).includes(normalizeText(filterValue).trim());

export function DataTable<TData>({
  columns,
  data,
  loading = false,
  searchPlaceholder = 'Filtrar resultados...',
  hideSearch = false,
  toolbar,
  emptyTitle = 'Sin registros encontrados',
  emptyDescription = 'Ajuste los filtros o registre un nuevo elemento.',
  defaultPageSize = 10,
  serverPagination,
  onRowClick,
}: DataTableProps<TData>): React.JSX.Element {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState('');

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: accentInsensitiveFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(serverPagination
      ? { manualPagination: true, pageCount: serverPagination.totalPages }
      : { getPaginationRowModel: getPaginationRowModel() }),
    initialState: {
      pagination: {
        pageSize: serverPagination?.pageSize ?? defaultPageSize,
      },
    },
  });

  const currentPage = serverPagination
    ? serverPagination.page
    : table.getState().pagination.pageIndex + 1;
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.max(1, table.getPageCount());
  const totalCount = serverPagination
    ? serverPagination.totalItems
    : table.getFilteredRowModel().rows.length;

  return (
    <div className="space-y-3">
      {!hideSearch || toolbar ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {!hideSearch ? (
            <SearchInput
              value={globalFilter}
              onChange={setGlobalFilter}
              placeholder={searchPlaceholder}
              containerClassName="sm:max-w-xs"
            />
          ) : (
            <div />
          )}
          {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="bg-muted/40 hover:bg-muted/40">
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <TableHead key={header.id} className="whitespace-nowrap text-xs font-semibold">
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 hover:text-foreground"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <TableRow key={`sk-${idx}`}>
                  {columns.map((__, cIdx) => (
                    <TableCell key={`sk-${idx}-${cIdx}`}>
                      <Skeleton className="h-4 w-full max-w-[160px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-10 text-center">
                  <p className="text-sm font-medium text-foreground">{emptyTitle}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{emptyDescription}</p>
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={onRowClick ? 'cursor-pointer hover:bg-muted/50' : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="py-2.5 text-sm">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
        <div className="tabular-nums">
          Mostrando página <span className="font-semibold text-foreground">{currentPage}</span> de{' '}
          <span className="font-semibold text-foreground">{totalPages}</span> ·{' '}
          <span className="font-semibold text-foreground">{totalCount}</span> registro(s)
        </div>
        <div className="flex items-center gap-2">
          {!serverPagination ? (
            <select
              aria-label="Filas por página"
              className="h-8 rounded-md border border-input bg-card px-2 text-xs text-foreground"
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
            >
              {[10, 20, 50].map((size) => (
                <option key={size} value={size}>
                  {size} / pág
                </option>
              ))}
            </select>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5"
            onClick={() =>
              serverPagination
                ? serverPagination.onPageChange(Math.max(1, serverPagination.page - 1))
                : table.previousPage()
            }
            disabled={serverPagination ? serverPagination.page <= 1 : !table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Anterior
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5"
            onClick={() =>
              serverPagination
                ? serverPagination.onPageChange(
                    Math.min(serverPagination.totalPages, serverPagination.page + 1),
                  )
                : table.nextPage()
            }
            disabled={
              serverPagination
                ? serverPagination.page >= serverPagination.totalPages
                : !table.getCanNextPage()
            }
          >
            Siguiente
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
