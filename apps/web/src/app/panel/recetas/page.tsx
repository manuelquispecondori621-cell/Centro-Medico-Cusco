'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { zodResolver } from '@/lib/zod-form-resolver';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Eye, FileText, Pill, Plus, Printer, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PrintableDocumentModal } from '@/components/documents/PrintableDocumentModal';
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
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  type MedicationCatalogItem,
  type PrescriptionRecord,
  clinicalApi,
} from '@/lib/clinical-api';

const medicationSchema = z.object({
  code: z.string().trim().min(2, 'Código requerido').max(50),
  genericName: z.string().trim().min(2, 'Nombre genérico (DCI) requerido').max(200),
  commercialName: z.string().trim().max(200).optional(),
  presentation: z.string().trim().max(150).optional(),
  concentration: z.string().trim().max(100).optional(),
  pharmaceuticalForm: z.string().trim().max(100).optional(),
  administrationRoute: z.string().trim().max(80).optional(),
});

type MedicationValues = z.infer<typeof medicationSchema>;

export default function PrescriptionsPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [rxPage, setRxPage] = React.useState(1);
  const [rxSearch, setRxSearch] = React.useState('');
  const [filterDoctorId, setFilterDoctorId] = React.useState('');
  const [medSearch, setMedSearch] = React.useState('');
  const debouncedRxSearch = useDebouncedValue(rxSearch, 250);
  const debouncedMedSearch = useDebouncedValue(medSearch, 250);

  const [selectedRx, setSelectedRx] = React.useState<PrescriptionRecord | null>(null);
  const [printRx, setPrintRx] = React.useState<PrescriptionRecord | null>(null);
  const [newMedOpen, setNewMedOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [excelFile, setExcelFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const medForm = useForm<MedicationValues>({
    resolver: zodResolver(medicationSchema),
    defaultValues: {
      code: '',
      genericName: '',
      commercialName: '',
      presentation: '',
      concentration: '',
      pharmaceuticalForm: '',
      administrationRoute: 'Oral',
    },
  });

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });
  const perms = meQuery.data?.permissions ?? [];
  const roles = meQuery.data?.roles ?? [];
  const isAdmin = roles.includes('ADMIN');
  const canManageMedications =
    perms.includes('prescriptions.manage') || perms.includes('doctors.manage');

  const doctorsQuery = useQuery({
    queryKey: ['doctors', 'filter-rx'],
    enabled: isAdmin,
    queryFn: async () => {
      const res = await clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' }));
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const rxQuery = useQuery({
    queryKey: ['prescriptions', 'list', rxPage, debouncedRxSearch, filterDoctorId],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(rxPage), pageSize: '20' });
      if (debouncedRxSearch.trim()) params.set('q', debouncedRxSearch.trim());
      if (isAdmin && filterDoctorId) params.set('doctorId', filterDoctorId);
      const res = await clinicalApi.listPrescriptions(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando recetas emitidas');
      return res.data;
    },
  });

  const medsQuery = useQuery({
    queryKey: ['catalog', 'medications', debouncedMedSearch],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await clinicalApi.searchMedications(debouncedMedSearch.trim(), 100);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando medicamentos');
      return res.data.items;
    },
  });

  async function handleDownloadPdf(rxId: string): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.downloadPrescriptionPdf(rxId);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo descargar el PDF.' });
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleDownloadMedTemplate(): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.downloadMedicationsTemplate();
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo descargar la plantilla.' });
      return;
    }
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-medicamentos.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function onCreateMedication(values: MedicationValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.createMedication(values);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo guardar el medicamento.' });
      return;
    }
    setNewMedOpen(false);
    medForm.reset();
    setFeedback({ variant: 'success', text: 'Medicamento guardado en el catálogo clínico.' });
    await queryClient.invalidateQueries({ queryKey: ['catalog', 'medications'] });
  }

  async function handleImportExcel(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!excelFile) return;
    setUploading(true);
    setFeedback(null);
    const res = await clinicalApi.importMedicationsExcel(excelFile);
    setUploading(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'Error importando medicamentos.' });
      return;
    }
    setImportOpen(false);
    setExcelFile(null);
    setFeedback({
      variant: 'success',
      text: `Importación Excel completada: ${res.data.imported} nuevos, ${res.data.updated} actualizados.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['catalog', 'medications'] });
  }

  const rxColumns = React.useMemo<ColumnDef<PrescriptionRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'prescriptionNumber',
        header: 'N° Receta',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-primary">
            {row.original.prescriptionNumber}
          </span>
        ),
      },
      {
        accessorKey: 'issuedAt',
        header: 'Fecha Emisión',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {row.original.issuedAt.slice(0, 10)}
          </span>
        ),
      },
      {
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => r.patient?.fullName ?? '',
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.patient?.fullName ?? '—'}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.patient?.medicalRecordNumber ?? ''}
            </p>
          </div>
        ),
      },
      {
        id: 'doctor',
        header: 'Médico / CMP',
        accessorFn: (r) => r.doctor?.fullName ?? '',
        cell: ({ row }) => (
          <div>
            <p className="text-sm">{row.original.doctor?.fullName ?? '—'}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.doctor?.cmpNumber ? `CMP ${row.original.doctor.cmpNumber}` : ''}
            </p>
          </div>
        ),
      },
      {
        id: 'items',
        header: 'Ítems',
        cell: ({ row }) => <Badge variant="secondary">{row.original.items.length} med.</Badge>,
      },
      {
        id: 'actions',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setSelectedRx(row.original)}>
              <Eye className="h-3.5 w-3.5" />
              Ver
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPrintRx(row.original)}>
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </Button>
            <Button size="sm" onClick={() => void handleDownloadPdf(row.original.id)}>
              <Download className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const medColumns = React.useMemo<ColumnDef<MedicationCatalogItem, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Código',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span>,
      },
      {
        accessorKey: 'genericName',
        header: 'Nombre Genérico (DCI)',
        cell: ({ row }) => <span className="font-medium">{row.original.genericName}</span>,
      },
      {
        accessorKey: 'commercialName',
        header: 'Comercial',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.commercialName ?? '—'}
          </span>
        ),
      },
      {
        accessorKey: 'concentration',
        header: 'Concentración',
        cell: ({ row }) => <span className="text-xs">{row.original.concentration ?? '—'}</span>,
      },
      {
        accessorKey: 'pharmaceuticalForm',
        header: 'Forma / Presentación',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {[row.original.pharmaceuticalForm, row.original.presentation]
              .filter(Boolean)
              .join(' · ') || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'administrationRoute',
        header: 'Vía',
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.administrationRoute ?? '—'}</Badge>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prescripción y Vademécum"
        title="Recetas"
        description="Registro histórico de recetas médicas emitidas con copia inmutable de medicamentos y catálogo importable desde Excel."
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      <Tabs defaultValue="issued">
        <TabsList>
          <TabsTrigger value="issued">
            <FileText className="h-4 w-4" />
            Recetas Emitidas
          </TabsTrigger>
          <TabsTrigger value="catalog">
            <Pill className="h-4 w-4" />
            Catálogo de Medicamentos
          </TabsTrigger>
        </TabsList>

        <TabsContent value="issued" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={rxSearch}
              onChange={(v) => {
                setRxSearch(v);
                setRxPage(1);
              }}
              loading={rxQuery.isFetching}
              placeholder="Buscar por N° receta, paciente o médico..."
              containerClassName="w-full max-w-md"
            />
            {isAdmin ? (
              <Select
                value={filterDoctorId}
                onChange={(e) => {
                  setFilterDoctorId(e.target.value);
                  setRxPage(1);
                }}
                className="w-64"
                aria-label="Filtrar recetas por médico"
              >
                <option value="">Todos los médicos prescriptores</option>
                {(doctorsQuery.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortCode} · Dr(a). {d.fullName}
                  </option>
                ))}
              </Select>
            ) : (
              <Badge variant="outline" className="border-[#B8DFE4] bg-[#EDF7F8] text-[#163F73]">
                Mostrando únicamente sus recetas emitidas
              </Badge>
            )}
          </div>
          <DataTable
            columns={rxColumns}
            data={rxQuery.data?.items ?? []}
            loading={rxQuery.isLoading}
            hideSearch
            serverPagination={
              rxQuery.data
                ? {
                    ...rxQuery.data.meta,
                    onPageChange: setRxPage,
                  }
                : undefined
            }
            emptyTitle="Sin recetas emitidas"
            emptyDescription="Las recetas emitidas desde el Consultorio Médico aparecerán aquí con su PDF archivado."
          />
        </TabsContent>

        <TabsContent value="catalog" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchInput
              value={medSearch}
              onChange={setMedSearch}
              loading={medsQuery.isFetching}
              placeholder="Buscar medicamento por código, genérico o comercial..."
              containerClassName="max-w-md"
            />
            {canManageMedications ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleDownloadMedTemplate()}
                >
                  <Download className="h-4 w-4" />
                  Plantilla Excel
                </Button>
                <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Importar Excel
                </Button>
                <Button size="sm" onClick={() => setNewMedOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Nuevo Medicamento
                </Button>
              </div>
            ) : null}
          </div>

          <DataTable
            columns={medColumns}
            data={medsQuery.data ?? []}
            loading={medsQuery.isLoading}
            hideSearch
            emptyTitle="Vademécum vacío"
            emptyDescription="Importe su catálogo oficial desde Excel (.xlsx) o registre un medicamento manualmente."
          />
        </TabsContent>
      </Tabs>

      {/* Prescription Snapshot Modal */}
      <Dialog open={Boolean(selectedRx)} onOpenChange={(o) => !o && setSelectedRx(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Receta {selectedRx?.prescriptionNumber}</DialogTitle>
            <DialogDescription>
              Paciente: {selectedRx?.patient?.fullName ?? '—'} · Médico:{' '}
              {selectedRx?.doctor?.fullName ?? '—'}{' '}
              {selectedRx?.doctor?.cmpNumber ? `(CMP ${selectedRx.doctor.cmpNumber})` : ''}
            </DialogDescription>
          </DialogHeader>
          {selectedRx ? (
            <div className="space-y-3">
              {selectedRx.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-muted/30 p-3 text-sm"
                >
                  <p className="font-semibold">
                    {idx + 1}. {item.medicationNameSnapshot} {item.concentrationSnapshot ?? ''} (
                    {item.pharmaceuticalFormSnapshot ?? item.presentationSnapshot ?? 'N/A'})
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Dosis: {item.dose} · Frecuencia: {item.frequency} · Duración: {item.duration} ·
                    Vía: {item.administrationRoute} · Cantidad: {item.totalQuantity}{' '}
                    {item.quantityUnit}
                  </p>
                  {item.instructions ? (
                    <p className="mt-1 text-xs">Indicaciones: {item.instructions}</p>
                  ) : null}
                </div>
              ))}
              <DialogFooter>
                <Button onClick={() => void handleDownloadPdf(selectedRx.id)}>
                  <Download className="h-4 w-4" />
                  Descargar PDF Oficial
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Create Medication Modal (RHF + Zod) */}
      <Dialog open={newMedOpen} onOpenChange={setNewMedOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Medicamento en Catálogo</DialogTitle>
            <DialogDescription>
              Los datos se conservarán como copia inmutable cada vez que se emita una receta.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={medForm.handleSubmit(onCreateMedication)}
            className="space-y-3"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Código</Label>
                <Input {...medForm.register('code')} placeholder="MED-LOS-50" />
                {medForm.formState.errors.code ? (
                  <p className="text-xs text-red-600">{medForm.formState.errors.code.message}</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Nombre Genérico (DCI)</Label>
                <Input {...medForm.register('genericName')} placeholder="Losartán Potásico" />
                {medForm.formState.errors.genericName ? (
                  <p className="text-xs text-red-600">
                    {medForm.formState.errors.genericName.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Nombre Comercial</Label>
                <Input {...medForm.register('commercialName')} />
              </div>
              <div className="space-y-1">
                <Label>Concentración</Label>
                <Input {...medForm.register('concentration')} placeholder="50 mg" />
              </div>
              <div className="space-y-1">
                <Label>Forma Farmacéutica</Label>
                <Input
                  {...medForm.register('pharmaceuticalForm')}
                  placeholder="Tableta recubierta"
                />
              </div>
              <div className="space-y-1">
                <Label>Presentación</Label>
                <Input {...medForm.register('presentation')} placeholder="Caja x 30 tabletas" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Vía de Administración</Label>
                <Input {...medForm.register('administrationRoute')} placeholder="Oral" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewMedOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={medForm.formState.isSubmitting}>
                Guardar Medicamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import Excel Modal */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Importar Medicamentos desde Excel</DialogTitle>
            <DialogDescription>
              Seleccione un archivo .xlsx siguiendo la plantilla oficial.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleImportExcel(e)} className="space-y-4">
            <Input
              type="file"
              accept=".xlsx"
              onChange={(e) => setExcelFile(e.target.files?.[0] ?? null)}
              required
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={uploading || !excelFile}>
                {uploading ? 'Importando...' : 'Importar Excel'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {printRx ? (
        <PrintableDocumentModal
          open={Boolean(printRx)}
          onOpenChange={(o) => !o && setPrintRx(null)}
          documentTypeLabel="RECETA MÉDICA"
          documentCode={printRx.prescriptionNumber}
          issuedAtLabel={`Emisión: ${printRx.issuedAt.slice(0, 16).replace('T', ' ')}`}
          doctorSignature={
            printRx.doctor
              ? {
                  fullName: printRx.doctor.fullName,
                  specialtyName: printRx.specialty?.name ?? null,
                  cmpNumber: printRx.doctor.cmpNumber,
                  rneNumber: printRx.doctor.rneNumber ?? null,
                }
              : null
          }
        >
          {/* Ficha de filiación del paciente y vigencia */}
          <div className="print-avoid-break grid gap-3 rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] p-3.5 text-xs sm:grid-cols-3">
            <div className="sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Paciente
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#142638]">
                {printRx.patient?.fullName ?? '—'}
              </p>
              <p className="mt-0.5 text-[#536778]">
                Historia Clínica:{' '}
                <strong className="font-semibold text-[#163F73]">
                  {printRx.patient?.medicalRecordNumber ?? '—'}
                </strong>
              </p>
            </div>
            <div className="space-y-1 border-t border-[#D6E1E8] pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                  Especialidad
                </p>
                <p className="font-semibold text-[#138092]">
                  {printRx.specialty?.name ?? 'Consulta Externa'}
                </p>
              </div>
              {printRx.validUntil ? (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                    Vigencia
                  </p>
                  <p className="font-semibold text-[#142638]">{printRx.validUntil}</p>
                </div>
              ) : null}
            </div>
          </div>

          {/* Prescripción farmacológica Rp. */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 border-b border-[#D6E1E8] pb-1.5">
              <span className="h-3.5 w-1 rounded-full bg-[#138092]" />
              <span className="rounded bg-[#163F73] px-1.5 py-0.5 text-[11px] font-bold text-white">
                Rp.
              </span>
              <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                Prescripción Farmacológica e Indicaciones
              </p>
            </div>

            {printRx.items.map((item, idx) => (
              <div
                key={item.id}
                className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3.5px] border-l-[#138092] bg-white p-3 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#163F73] text-[10px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-bold text-[#142638]">
                        {item.medicationNameSnapshot}
                        {item.concentrationSnapshot ? ` — ${item.concentrationSnapshot}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="rounded border border-[#B8DFE4] bg-[#EDF7F8] px-2 py-0.5 font-mono text-[11px] font-bold text-[#163F73]">
                    Cant.: {item.totalQuantity} {item.quantityUnit}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-md border border-[#E7EEF3] bg-[#F7FAFC] px-2.5 py-2 sm:grid-cols-4">
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                      Dosis
                    </p>
                    <p className="font-semibold text-[#142638]">{item.dose}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                      Vía
                    </p>
                    <p className="font-semibold text-[#142638]">{item.administrationRoute}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                      Frecuencia
                    </p>
                    <p className="font-semibold text-[#142638]">{item.frequency}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                      Duración
                    </p>
                    <p className="font-semibold text-[#142638]">{item.duration}</p>
                  </div>
                </div>

                {item.instructions ? (
                  <p className="mt-2 italic text-[#245B85]">
                    <strong className="not-italic font-semibold">Indicaciones:</strong>{' '}
                    {item.instructions}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          {printRx.generalIndications ? (
            <div className="print-avoid-break rounded-lg border border-[#EED9A4] border-l-[3.5px] border-l-[#E7AE39] bg-[#FDF8EB] p-3.5 text-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#163F73]">
                Indicaciones Generales y Recomendaciones
              </p>
              <p className="mt-1 whitespace-pre-wrap text-[#142638]">
                {printRx.generalIndications}
              </p>
            </div>
          ) : null}
        </PrintableDocumentModal>
      ) : null}
    </div>
  );
}
