'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BellRing, CheckCircle2, Clock3, RefreshCw, Stethoscope } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { type WaitingQueueItem, clinicalApi } from '@/lib/clinical-api';
import { getTodayLimaDate, PRIORITY_META } from '../agenda/agenda-status';

const QUEUE_STATUS_LABELS: Record<string, string> = {
  WAITING: 'Pendiente de Triaje',
  CALLED: 'Listo para Médico',
  IN_ATTENTION: 'En Consulta',
  COMPLETED: 'Atendido',
  CANCELLED: 'Cancelado',
  NO_SHOW: 'No asistió',
};

export default function WaitingQueuePage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [date, setDate] = React.useState(() => getTodayLimaDate());
  const [statusFilter, setStatusFilter] = React.useState('');
  const [priorityFilter, setPriorityFilter] = React.useState('');
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const queueQuery = useQuery({
    queryKey: ['waiting-queue', date],
    queryFn: async () => {
      const res = await clinicalApi.listWaitingQueue(new URLSearchParams({ date }));
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error al cargar cola de espera');
      return res.data;
    },
    refetchInterval: 20_000,
  });

  const filteredItems = React.useMemo(() => {
    const items = queueQuery.data?.items ?? [];
    return items.filter((item) => {
      if (statusFilter && item.queueStatus !== statusFilter) return false;
      if (priorityFilter && item.priority !== priorityFilter) return false;
      return true;
    });
  }, [queueQuery.data, statusFilter, priorityFilter]);

  const handleCall = React.useCallback(
    async (entry: WaitingQueueItem): Promise<void> => {
      setFeedback(null);
      const res = await clinicalApi.updateWaitingQueueEntry(entry.id, { action: 'CALL' });
      if (!res.ok) {
        setFeedback({ variant: 'error', text: res.error ?? 'No se pudo llamar al paciente.' });
        return;
      }
      setFeedback({
        variant: 'success',
        text: `Triaje completado para ${entry.ticketNumber} (${entry.appointment.patient.fullName}). Ahora aparece en la bandeja del médico.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['waiting-queue'] });
    },
    [queryClient],
  );

  const handleTransition = React.useCallback(
    async (entry: WaitingQueueItem, action: 'START_CONSULTATION' | 'COMPLETE'): Promise<void> => {
      setFeedback(null);
      const res = await clinicalApi.updateWaitingQueueEntry(entry.id, { action });
      if (!res.ok) {
        setFeedback({ variant: 'error', text: res.error ?? 'No se pudo actualizar el turno.' });
        return;
      }
      setFeedback({
        variant: 'success',
        text: `Ticket ${entry.ticketNumber} actualizado correctamente.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['waiting-queue'] });
    },
    [queryClient],
  );

  const columns = React.useMemo<ColumnDef<WaitingQueueItem, unknown>[]>(
    () => [
      {
        accessorKey: 'ticketNumber',
        header: 'Ticket',
        cell: ({ row }) => (
          <span className="font-mono text-sm font-bold text-primary">
            {row.original.ticketNumber}
          </span>
        ),
      },
      {
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => r.appointment.patient.fullName,
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.appointment.patient.fullName}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.appointment.patient.medicalRecordNumber}
            </p>
          </div>
        ),
      },
      {
        id: 'doctor',
        header: 'Médico / Consultorio',
        accessorFn: (r) => `${r.appointment.doctor.fullName} ${r.consultingRoom?.name ?? ''}`,
        cell: ({ row }) => (
          <div>
            <p className="text-sm">{row.original.appointment.doctor.fullName}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.consultingRoom?.name ?? 'Sin consultorio asignado'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'priority',
        header: 'Prioridad',
        cell: ({ row }) => {
          const meta = PRIORITY_META[row.original.priority];
          return (
            <Badge
              variant={
                row.original.priority === 'URGENT'
                  ? 'warning'
                  : row.original.priority === 'PREFERENTIAL'
                    ? 'default'
                    : 'outline'
              }
            >
              {meta?.label ?? row.original.priority}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'queueStatus',
        header: 'Estado',
        cell: ({ row }) => (
          <Badge variant={row.original.queueStatus === 'COMPLETED' ? 'success' : 'secondary'}>
            {QUEUE_STATUS_LABELS[row.original.queueStatus] ?? row.original.queueStatus}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            {row.original.queueStatus === 'WAITING' ? (
              <Button
                size="sm"
                className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
                onClick={() => void handleCall(row.original)}
              >
                <BellRing className="h-3.5 w-3.5" />
                Triaje listo → Pasar a Médico
              </Button>
            ) : null}
            {row.original.queueStatus === 'CALLED' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleTransition(row.original, 'START_CONSULTATION')}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Ingresar a Consulta
              </Button>
            ) : null}
            {row.original.queueStatus === 'IN_ATTENTION' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleTransition(row.original, 'COMPLETE')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Marcar Atendido
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [handleCall, handleTransition],
  );

  const summary = queueQuery.data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Flujo de Sala de Espera"
        title="Cola de espera"
        description="Gestión de turnos priorizados (Urgente, Preferencial, Normal), llamado a consultorio y seguimiento en vivo."
        badges={
          <Badge variant="outline">
            <Clock3 className="mr-1 h-3 w-3" />
            Auto-actualización 20s
          </Badge>
        }
        actions={
          <>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 w-40"
            />
            <Button variant="outline" size="sm" onClick={() => void queueQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {queueQuery.error ? (
        <Alert variant="error">
          {queueQuery.error instanceof Error ? queueQuery.error.message : 'Error de cola'}
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">En Espera</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">
              {summary?.waiting ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total del día</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700">
              {summary?.total ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">En Consulta</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
              {summary?.inAttention ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Atendidos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
              {summary?.completed ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filteredItems}
        loading={queueQuery.isLoading}
        searchPlaceholder="Buscar ticket, paciente o médico..."
        toolbar={
          <>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-36"
            >
              <option value="">Todos los estados</option>
              <option value="WAITING">En Espera</option>
              <option value="CALLED">Llamado</option>
              <option value="IN_ATTENTION">En Consulta</option>
              <option value="COMPLETED">Atendido</option>
            </Select>
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 w-36"
            >
              <option value="">Todas prioridades</option>
              <option value="URGENT">Urgente</option>
              <option value="PREFERENTIAL">Preferencial</option>
              <option value="NORMAL">Normal</option>
            </Select>
          </>
        }
        emptyTitle="Sin pacientes en cola para esta fecha"
        emptyDescription="Cuando recepción registre la llegada de un paciente aparecerá automáticamente aquí."
      />
    </div>
  );
}
