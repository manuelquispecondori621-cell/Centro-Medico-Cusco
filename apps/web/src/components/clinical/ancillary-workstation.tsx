'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ExternalLink, Plus, RefreshCw } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { type AncillaryOrderRecord, type PatientRecord, clinicalApi } from '@/lib/clinical-api';
import { PatientQuickPicker } from '@/app/panel/agenda/components/PatientQuickPicker';

interface Props {
  domain: 'LABORATORIO' | 'IMAGENES';
}

export function AncillaryWorkstation({ domain }: Props): React.JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isLab = domain === 'LABORATORIO';
  const basePath = isLab ? '/panel/laboratorio' : '/panel/imagenes';

  // Por defecto muestra pendientes para atender rápido (sin aspecto de dashboard)
  const [trayStatus, setTrayStatus] = React.useState<string>('PENDIENTE');
  const [subType, setSubType] = React.useState<string>(isLab ? 'LABORATORIO_ALL' : 'IMAGENES');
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

  // Trae todas las órdenes del dominio para filtrar al instante y mostrar conteos reales en las pestañas
  const ordersQuery = useQuery({
    queryKey: ['ancillary', domain, subType],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('ancillaryType', subType);
      const res = await clinicalApi.listAncillaryOrders(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando bandeja de órdenes');
      return res.data;
    },
    refetchInterval: newOrderOpen ? false : 12_000,
  });

  const perms = meQuery.data?.permissions ?? [];
  const canCreate = perms.includes('ancillary_orders.manage');

  const filteredItems = React.useMemo(() => {
    const items = ordersQuery.data?.items ?? [];
    if (!trayStatus) return items;
    return items.filter((item) => item.trayStatus === trayStatus);
  }, [ordersQuery.data, trayStatus]);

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
    await queryClient.invalidateQueries({ queryKey: ['ancillary'] });
    router.push(`${basePath}/${res.data.id}`);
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
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => `${r.patient.fullName} ${r.patient.medicalRecordNumber}`,
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.patient.fullName}</p>
            <p className="text-xs text-muted-foreground">
              HC {row.original.patient.medicalRecordNumber}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'requestedStudyName',
        header: 'Exámenes Solicitados',
        cell: ({ row }) => (
          <div className="max-w-md">
            <p className="text-sm font-medium text-foreground">{row.original.requestedStudyName}</p>
            {row.original.orderedByDoctor ? (
              <p className="text-[11px] text-muted-foreground">
                Solicita: Dr(a). {row.original.orderedByDoctor.fullName}
              </p>
            ) : null}
          </div>
        ),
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
        header: 'Acción',
        enableSorting: false,
        cell: ({ row }) => (
          <Button size="sm" asChild className="bg-[#138092] text-white hover:bg-[#0f6b7a]">
            <Link href={`${basePath}/${row.original.id}`}>
              <ExternalLink className="h-3.5 w-3.5" />
              {row.original.trayStatus === 'COMPLETADA' ? 'Ver resultado' : 'Atender / Subir'}
            </Link>
          </Button>
        ),
      },
    ],
    [basePath],
  );

  const summary = ordersQuery.data?.summary;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={isLab ? 'Laboratorio Clínico' : 'Diagnóstico por Imágenes'}
        title={isLab ? 'Bandeja de Laboratorio' : 'Bandeja de Imágenes'}
        description={
          isLab
            ? 'Seleccione un paciente para tomar muestras y subir directamente el archivo de resultados de la máquina.'
            : 'Seleccione una orden para gestionar el estudio y subir el informe o imagen.'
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

      {/* Filtros directos por estado (sin tarjetas de dashboard) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'PENDIENTE', label: 'Pendientes', count: summary?.pendingCount ?? 0 },
            { id: 'EN_PROCESO', label: 'En proceso', count: summary?.inProcessCount ?? 0 },
            { id: 'COMPLETADA', label: 'Completadas', count: summary?.completedCount ?? 0 },
            { id: '', label: 'Todas', count: summary?.total ?? 0 },
          ].map((tab) => {
            const active = trayStatus === tab.id;
            return (
              <button
                key={tab.id || 'all'}
                type="button"
                onClick={() => setTrayStatus(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0C2947] bg-[#0C2947] text-white'
                    : 'border-border bg-white text-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-teal-400 text-slate-950' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {isLab ? (
          <Select
            value={subType}
            onChange={(e) => setSubType(e.target.value)}
            className="h-8 w-48 text-xs"
          >
            <option value="LABORATORIO_ALL">Todo Laboratorio y Patología</option>
            <option value="LABORATORIO">Laboratorio Clínico</option>
            <option value="ANATOMIA_PATOLOGICA">Anatomía Patológica</option>
          </Select>
        ) : (
          <Select
            value={subType}
            onChange={(e) => setSubType(e.target.value)}
            className="h-8 w-48 text-xs"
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
      </div>

      <DataTable
        columns={columns}
        data={filteredItems}
        loading={ordersQuery.isLoading}
        searchPlaceholder="Buscar por orden, paciente o examen..."
        emptyTitle={
          trayStatus === 'PENDIENTE'
            ? 'Sin órdenes pendientes'
            : isLab
              ? 'Sin órdenes de laboratorio en este estado'
              : 'Sin órdenes de imágenes en este estado'
        }
        emptyDescription="Cuando el médico envíe un paciente desde el consultorio, aparecerá aquí automáticamente."
      />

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
