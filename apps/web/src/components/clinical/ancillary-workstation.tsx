'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, Plus, RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { type AncillaryOrderRecord, type PatientRecord, clinicalApi } from '@/lib/clinical-api';
import { PatientQuickPicker } from '@/app/panel/agenda/components/PatientQuickPicker';
import { OrderDetailWorkspace } from '@/app/panel/auxiliares/components/OrderDetailWorkspace';

interface Props {
  domain: 'LABORATORIO' | 'IMAGENES';
}

export function AncillaryWorkstation({ domain }: Props): React.JSX.Element {
  const queryClient = useQueryClient();
  const isLab = domain === 'LABORATORIO';

  const [trayStatus, setTrayStatus] = React.useState<string>('');
  const [subType, setSubType] = React.useState<string>(isLab ? 'LABORATORIO_ALL' : 'IMAGENES');
  const [selectedOrder, setSelectedOrder] = React.useState<AncillaryOrderRecord | null>(null);
  const detailRef = React.useRef<HTMLDivElement | null>(null);
  const [newOrderOpen, setNewOrderOpen] = React.useState(false);

  const [patient, setPatient] = React.useState<PatientRecord | null>(null);
  const [ancillaryType, setAncillaryType] = React.useState(isLab ? 'LABORATORIO' : 'ECOGRAFIA');
  const [requestedStudyName, setRequestedStudyName] = React.useState('');
  const [priority, setPriority] = React.useState('ROUTINE');
  const [clinicalIndication, setClinicalIndication] = React.useState('');
  const [observations, setObservations] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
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

  const ordersQuery = useQuery({
    queryKey: ['ancillary', domain, trayStatus, subType],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (trayStatus) params.set('trayStatus', trayStatus);
      params.set('ancillaryType', subType);
      const res = await clinicalApi.listAncillaryOrders(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando bandeja de órdenes');
      return res.data;
    },
    refetchInterval: newOrderOpen || Boolean(selectedOrder) ? false : 12_000,
  });

  const perms = meQuery.data?.permissions ?? [];
  const canCreate = perms.includes('ancillary_orders.manage');
  const canChangeStatus =
    perms.includes('ancillary_orders.manage') || perms.includes('ancillary_results.write');
  const canWriteResults =
    perms.includes('ancillary_results.write') || perms.includes('ancillary_results.validate');
  const canValidate = perms.includes('ancillary_results.validate');
  const canManageDocs = perms.includes('documents.manage');

  async function handleOpenOrder(id: string): Promise<void> {
    const res = await clinicalApi.getAncillaryOrder(id);
    if (res.ok && res.data) {
      setSelectedOrder(res.data);
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  async function handleCreateOrder(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!patient || !requestedStudyName.trim()) {
      setFeedback({ variant: 'error', text: 'Seleccione un paciente e indique el estudio.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const res = await clinicalApi.createAncillaryOrder({
      patientId: patient.id,
      ancillaryType,
      requestedStudyName: requestedStudyName.trim(),
      priority,
      ...(clinicalIndication.trim() ? { clinicalIndication: clinicalIndication.trim() } : {}),
      ...(observations.trim() ? { observations: observations.trim() } : {}),
    });
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo emitir la orden.' });
      return;
    }
    setNewOrderOpen(false);
    setRequestedStudyName('');
    setClinicalIndication('');
    setObservations('');
    setFeedback({
      variant: 'success',
      text: `Orden ${res.data.orderNumber} emitida correctamente.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['ancillary'] });
    setSelectedOrder(res.data);
  }

  const columns = React.useMemo<ColumnDef<AncillaryOrderRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: 'N° Orden',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-primary">
            {row.original.orderNumber}
          </span>
        ),
      },
      {
        accessorKey: 'ancillaryTypeLabel',
        header: 'Tipo',
        cell: ({ row }) => <Badge variant="outline">{row.original.ancillaryTypeLabel}</Badge>,
      },
      {
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => `${r.patient.fullName} ${r.patient.medicalRecordNumber}`,
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.patient.fullName}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.patient.medicalRecordNumber}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'requestedStudyName',
        header: 'Estudio Solicitado',
        cell: ({ row }) => <span className="text-sm">{row.original.requestedStudyName}</span>,
      },
      {
        accessorKey: 'trayStatus',
        header: 'Estado',
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.trayStatus === 'COMPLETADA'
                ? 'success'
                : row.original.trayStatus === 'EN_PROCESO'
                  ? 'default'
                  : 'warning'
            }
          >
            {row.original.trayStatus}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Gestión',
        enableSorting: false,
        cell: ({ row }) => (
          <Button size="sm" variant="outline" onClick={() => void handleOpenOrder(row.original.id)}>
            <Eye className="h-3.5 w-3.5" />
            Atender orden
          </Button>
        ),
      },
    ],
    [],
  );

  const summary = ordersQuery.data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isLab ? 'Laboratorio Clínico' : 'Diagnóstico por Imágenes'}
        title={isLab ? 'Laboratorio' : 'Imágenes'}
        description={
          isLab
            ? 'Bandeja de órdenes de laboratorio, carga de informes, adjuntos privados en MinIO y validación médica.'
            : 'Gestión de ecografías, radiografías y otros estudios con informes estructurados y adjuntos privados.'
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void ordersQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
            {canCreate ? (
              <Button size="sm" onClick={() => setNewOrderOpen(true)}>
                <Plus className="h-4 w-4" />
                Nueva Orden
              </Button>
            ) : null}
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {ordersQuery.error ? (
        <Alert variant="error">
          {ordersQuery.error instanceof Error ? ordersQuery.error.message : 'Error'}
        </Alert>
      ) : null}

      {selectedOrder ? (
        <div ref={detailRef} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedOrder(null);
                void ordersQuery.refetch();
              }}
            >
              ← Volver a la bandeja de órdenes
            </Button>
            <span className="text-xs text-muted-foreground">
              Atendiendo orden <strong>{selectedOrder.orderNumber}</strong>
            </span>
          </div>
          <OrderDetailWorkspace
            key={selectedOrder.id}
            order={selectedOrder}
            canChangeStatus={canChangeStatus}
            canWriteResults={canWriteResults}
            canValidate={canValidate}
            canManageDocuments={canManageDocs}
            onUpdated={(updated) => {
              setSelectedOrder(updated);
              void queryClient.invalidateQueries({ queryKey: ['ancillary'] });
            }}
            onOpenDocument={async (docId) => {
              const res = await clinicalApi.downloadDocument(docId);
              if (!res.ok || !res.data) {
                setFeedback({
                  variant: 'error',
                  text: res.error ?? 'No se pudo descargar el documento.',
                });
                return;
              }
              const url = URL.createObjectURL(res.data);
              window.open(url, '_blank', 'noopener,noreferrer');
              setTimeout(() => URL.revokeObjectURL(url), 60_000);
            }}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Total órdenes</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{summary?.total ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Pendientes</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">
                  {summary?.pendingCount ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">En proceso</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
                  {summary?.inProcessCount ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Completadas</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                  {summary?.completedCount ?? 0}
                </p>
              </CardContent>
            </Card>
          </div>

          <DataTable
            columns={columns}
            data={ordersQuery.data?.items ?? []}
            loading={ordersQuery.isLoading}
            searchPlaceholder="Buscar por orden, paciente o estudio..."
            toolbar={
              <>
                <Select
                  value={trayStatus}
                  onChange={(e) => setTrayStatus(e.target.value)}
                  className="h-9 w-36"
                >
                  <option value="">Todos los estados</option>
                  <option value="PENDIENTE">Pendientes</option>
                  <option value="EN_PROCESO">En proceso</option>
                  <option value="COMPLETADA">Completadas</option>
                </Select>
                {isLab ? (
                  <Select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    className="h-9 w-48"
                  >
                    <option value="LABORATORIO_ALL">Todo Laboratorio y Patología</option>
                    <option value="LABORATORIO">Laboratorio Clínico</option>
                    <option value="ANATOMIA_PATOLOGICA">Anatomía Patológica</option>
                  </Select>
                ) : (
                  <Select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    className="h-9 w-48"
                  >
                    <option value="IMAGENES">Todas las imágenes / apoyo</option>
                    <option value="ECOGRAFIA">Ecografía</option>
                    <option value="RADIOGRAFIA">Radiografía (Rayos X)</option>
                    <option value="TOMOGRAFIA">Tomografía (TAC)</option>
                    <option value="RESONANCIA">Resonancia (RMN)</option>
                    <option value="CARDIOLOGIA">Cardiología / EKG</option>
                    <option value="ENDOSCOPIA">Endoscopía</option>
                    <option value="PROCEDIMIENTOS">Procedimientos</option>
                    <option value="OTROS">Otros</option>
                  </Select>
                )}
              </>
            }
            emptyTitle={isLab ? 'Sin órdenes de laboratorio' : 'Sin órdenes de imágenes'}
            emptyDescription="Emita una nueva orden o cambie los filtros de estado."
          />
        </>
      )}

      <Dialog open={newOrderOpen} onOpenChange={setNewOrderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isLab ? 'Emitir Orden de Laboratorio' : 'Emitir Orden de Imágenes'}
            </DialogTitle>
            <DialogDescription>
              Vinculada al paciente en PostgreSQL con historial de estados y soporte multi-adjunto.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-3">
            <PatientQuickPicker selectedPatient={patient} onSelect={setPatient} />
            <div className="grid gap-3 sm:grid-cols-2">
              {!isLab ? (
                <div className="space-y-1">
                  <Label className="text-xs">Modalidad</Label>
                  <Select value={ancillaryType} onChange={(e) => setAncillaryType(e.target.value)}>
                    <option value="ECOGRAFIA">Ecografía</option>
                    <option value="RADIOGRAFIA">Radiografía</option>
                    <option value="OTROS">Otros</option>
                  </Select>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-xs">Prioridad</Label>
                <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="ROUTINE">Rutina</option>
                  <option value="URGENT">Urgente</option>
                  <option value="STAT">STAT (Inmediato)</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Estudio / Examen solicitado</Label>
              <Input
                value={requestedStudyName}
                onChange={(e) => setRequestedStudyName(e.target.value)}
                placeholder={
                  isLab
                    ? 'Ej. Hemograma completo + Glucosa basal'
                    : 'Ej. Ecografía abdominal completa / Rx de tórax PA'
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Indicación clínica</Label>
              <Textarea
                rows={2}
                value={clinicalIndication}
                onChange={(e) => setClinicalIndication(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Observaciones</Label>
              <Input value={observations} onChange={(e) => setObservations(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewOrderOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Emitiendo...' : 'Emitir Orden'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
