'use client';

import * as React from 'react';
import { Download, FileSpreadsheet, Search, Upload, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type Cie10Item, clinicalApi, type MedicationCatalogItem } from '@/lib/clinical-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';

interface CatalogImportModalProps {
  onClose: () => void;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CatalogImportModal({ onClose }: CatalogImportModalProps): React.JSX.Element {
  const [tab, setTab] = React.useState<'cie10' | 'medications'>('cie10');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [cieQuery, setCieQuery] = React.useState('');
  const debouncedCieQuery = useDebouncedValue(cieQuery, 220);
  const [cieItems, setCieItems] = React.useState<Cie10Item[]>([]);
  const [cieTotal, setCieTotal] = React.useState(0);

  const [medQuery, setMedQuery] = React.useState('');
  const debouncedMedQuery = useDebouncedValue(medQuery, 220);
  const [medItems, setMedItems] = React.useState<MedicationCatalogItem[]>([]);
  const [medTotal, setMedTotal] = React.useState(0);

  async function searchCie(): Promise<void> {
    const res = await clinicalApi.searchCie10(cieQuery, 20);
    if (res.ok && res.data) {
      setCieItems(res.data.items);
      setCieTotal(res.data.totalCatalogCount);
    }
  }

  async function searchMeds(): Promise<void> {
    const res = await clinicalApi.searchMedications(medQuery, 20);
    if (res.ok && res.data) {
      setMedItems(res.data.items);
      setMedTotal(res.data.totalCatalogCount);
    }
  }

  React.useEffect(() => {
    let active = true;
    void clinicalApi.searchCie10(debouncedCieQuery, 20).then((cRes) => {
      if (!active) return;
      if (cRes.ok && cRes.data) {
        setCieItems(cRes.data.items);
        setCieTotal(cRes.data.totalCatalogCount);
      }
    });
    return () => {
      active = false;
    };
  }, [debouncedCieQuery]);

  React.useEffect(() => {
    let active = true;
    void clinicalApi.searchMedications(debouncedMedQuery, 20).then((mRes) => {
      if (!active) return;
      if (mRes.ok && mRes.data) {
        setMedItems(mRes.data.items);
        setMedTotal(mRes.data.totalCatalogCount);
      }
    });
    return () => {
      active = false;
    };
  }, [debouncedMedQuery]);

  async function handleCieUpload(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.importCie10File(file);
    setBusy(false);
    e.target.value = '';
    if (!res.ok || !res.data) {
      setError(res.error ?? 'Error al importar catálogo CIE-10');
      return;
    }
    setNotice(
      `CIE-10 importado: ${res.data.imported} nuevos, ${res.data.updated} actualizados` +
        (res.data.errors.length > 0 ? ` (${res.data.errors.length} filas con observación)` : ''),
    );
    await searchCie();
  }

  async function handleMedUpload(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.importMedicationsExcel(file);
    setBusy(false);
    e.target.value = '';
    if (!res.ok || !res.data) {
      setError(res.error ?? 'Error al importar catálogo de medicamentos desde Excel');
      return;
    }
    setNotice(
      `Medicamentos importados: ${res.data.imported} nuevos, ${res.data.updated} actualizados` +
        (res.data.errors.length > 0 ? ` (${res.data.errors.length} filas con observación)` : ''),
    );
    await searchMeds();
  }

  async function handleDownloadTemplate(kind: 'cie10' | 'medications'): Promise<void> {
    setError(null);
    const res =
      kind === 'cie10'
        ? await clinicalApi.downloadCie10Template()
        : await clinicalApi.downloadMedicationsTemplate();
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo descargar la plantilla Excel');
      return;
    }
    triggerBlobDownload(
      res.data,
      kind === 'cie10' ? 'plantilla-cie10.xlsx' : 'plantilla-medicamentos.xlsx',
    );
  }

  return (
    <Card className="border-primary/40 shadow-md">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Catálogos Clínicos Importables (CIE-10 y Medicamentos Excel)
            </CardTitle>
            <CardDescription>
              Importe catálogos oficiales desde archivos Excel (.xlsx) o CSV. Los catálogos no se
              inventan en el seed inicial.
            </CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar catálogos">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === 'cie10' ? 'default' : 'outline'}
            onClick={() => setTab('cie10')}
          >
            Catálogo CIE-10 ({cieTotal})
          </Button>
          <Button
            size="sm"
            variant={tab === 'medications' ? 'default' : 'outline'}
            onClick={() => setTab('medications')}
          >
            Catálogo de Medicamentos ({medTotal})
          </Button>
        </div>

        {error ? <Alert variant="error">{error}</Alert> : null}
        {notice ? <Alert variant="success">{notice}</Alert> : null}

        {tab === 'cie10' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 p-3">
              <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">
                <Upload className="h-3.5 w-3.5" />
                {busy ? 'Importando...' : 'Importar CIE-10 (.xlsx / .csv)'}
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => void handleCieUpload(e)}
                />
              </Label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleDownloadTemplate('cie10')}
              >
                <Download className="h-3.5 w-3.5" />
                Descargar plantilla Excel
              </Button>
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="Buscar CIE-10 por código (ej. I10) o descripción..."
                value={cieQuery}
                onChange={(e) => setCieQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void searchCie();
                  }
                }}
              />
              <Button size="sm" variant="secondary" onClick={() => void searchCie()}>
                <Search className="h-4 w-4" />
                Buscar
              </Button>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-md border border-border">
              {cieItems.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">
                  No hay códigos CIE-10 cargados o coincidentes. Importe su archivo Excel/CSV.
                </p>
              ) : (
                <ul className="divide-y divide-border text-xs">
                  {cieItems.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div>
                        <Badge variant="outline" className="mr-2 font-mono">
                          {c.code}
                        </Badge>
                        <span className="text-foreground">{c.description}</span>
                      </div>
                      {c.chapter ? (
                        <span className="text-[11px] text-muted-foreground">Cap. {c.chapter}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 p-3">
              <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">
                <Upload className="h-3.5 w-3.5" />
                {busy ? 'Importando...' : 'Importar Medicamentos (.xlsx)'}
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => void handleMedUpload(e)}
                />
              </Label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleDownloadTemplate('medications')}
              >
                <Download className="h-3.5 w-3.5" />
                Descargar plantilla Excel
              </Button>
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="Buscar medicamento por DCI, marca, concentración o presentación..."
                value={medQuery}
                onChange={(e) => setMedQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void searchMeds();
                  }
                }}
              />
              <Button size="sm" variant="secondary" onClick={() => void searchMeds()}>
                <Search className="h-4 w-4" />
                Buscar
              </Button>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-md border border-border">
              {medItems.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">
                  No hay medicamentos cargados o coincidentes. Importe su archivo Excel (.xlsx).
                </p>
              ) : (
                <ul className="divide-y divide-border text-xs">
                  {medItems.map((m) => (
                    <li key={m.id} className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {m.code}
                        </Badge>
                        <strong className="text-foreground">{m.genericName}</strong>
                        {m.commercialName ? (
                          <span className="text-muted-foreground">({m.commercialName})</span>
                        ) : null}
                        <span className="text-primary">{m.concentration}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {m.pharmaceuticalForm}
                        {m.presentation ? ` · ${m.presentation}` : ''} · Vía:{' '}
                        {m.administrationRoute}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
