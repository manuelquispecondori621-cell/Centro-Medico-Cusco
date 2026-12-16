'use client';

import * as React from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Upload } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { type Cie10Item, clinicalApi } from '@/lib/clinical-api';

export default function DiagnosesCatalogPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [importOpen, setImportOpen] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });
  const perms = meQuery.data?.permissions ?? [];
  const canImportCie10 = perms.includes('consultations.write') || perms.includes('doctors.manage');

  const cie10Query = useQuery({
    queryKey: ['catalog', 'cie10', debouncedSearch],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await clinicalApi.searchCie10(debouncedSearch.trim(), 100);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error consultando catálogo CIE-10');
      return res.data.items;
    },
  });

  async function handleDownloadTemplate(): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.downloadCie10Template();
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo descargar la plantilla.' });
      return;
    }
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-cie10.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function handleImport(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    const res = await clinicalApi.importCie10File(file);
    setUploading(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'Error importando archivo CIE-10.' });
      return;
    }
    setImportOpen(false);
    setFile(null);
    setFeedback({
      variant: 'success',
      text: `Importación completada: ${res.data.imported} nuevos, ${res.data.updated} actualizados.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['catalog', 'cie10'] });
  }

  const columns = React.useMemo<ColumnDef<Cie10Item, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Código CIE-10',
        cell: ({ row }) => (
          <Badge variant="default" className="font-mono">
            {row.original.code}
          </Badge>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Descripción Clínica',
        cell: ({ row }) => <span className="font-medium">{row.original.description}</span>,
      },
      {
        accessorKey: 'chapter',
        header: 'Capítulo',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.chapter ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'catalogVersion',
        header: 'Versión',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.catalogVersion ?? '—'}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catálogo Clínico Oficial"
        title="Diagnósticos (CIE-10)"
        description="Búsqueda por código o descripción e importación masiva desde Excel (.xlsx) o CSV. Nunca se inventan diagnósticos automáticos."
        actions={
          canImportCie10 ? (
            <>
              <Button variant="outline" size="sm" onClick={() => void handleDownloadTemplate()}>
                <Download className="h-4 w-4" />
                Plantilla Excel
              </Button>
              <Button size="sm" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" />
                Importar CIE-10
              </Button>
            </>
          ) : undefined
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {cie10Query.error ? (
        <Alert variant="error">
          {cie10Query.error instanceof Error ? cie10Query.error.message : 'Error'}
        </Alert>
      ) : null}

      <SearchInput
        value={search}
        onChange={setSearch}
        loading={cie10Query.isFetching}
        placeholder="Buscar por código (ej. I10) o descripción..."
        containerClassName="max-w-md"
      />

      <DataTable
        columns={columns}
        data={cie10Query.data ?? []}
        loading={cie10Query.isLoading}
        hideSearch
        emptyTitle="Catálogo CIE-10 vacío o sin coincidencias"
        emptyDescription="Descargue la plantilla Excel e importe el catálogo oficial CIE-10."
      />

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Importar Catálogo CIE-10</DialogTitle>
            <DialogDescription>
              Seleccione un archivo .xlsx o .csv con columnas code, description, chapter y category.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleImport(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cie10-file">Archivo Excel / CSV</Label>
              <Input
                id="cie10-file"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={uploading || !file}>
                {uploading ? 'Importando...' : 'Importar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
