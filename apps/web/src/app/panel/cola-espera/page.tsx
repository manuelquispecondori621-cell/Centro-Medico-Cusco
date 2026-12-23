'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, CheckCircle2, Clock3, HeartPulse, RefreshCw } from 'lucide-react';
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

  // Modal de registro obligatorio de signos vitales de Triaje
  const [triageEntry, setTriageEntry] = React.useState<WaitingQueueItem | null>(null);
  const [weightKg, setWeightKg] = React.useState('');
  const [heightCm, setHeightCm] = React.useState('');
  const [temperatureCelsius, setTemperatureCelsius] = React.useState('');
  const [systolicBp, setSystolicBp] = React.useState('');
  const [diastolicBp, setDiastolicBp] = React.useState('');
  const [heartRate, setHeartRate] = React.useState('');
  const [respiratoryRate, setRespiratoryRate] = React.useState('');
  const [oxygenSat, setOxygenSat] = React.useState('');
  const [triageNotes, setTriageNotes] = React.useState('');
  const [savingTriage, setSavingTriage] = React.useState(false);

  const queueQuery = useQuery({
    queryKey: ['waiting-queue', date],
    queryFn: async () => {
      const res = await clinicalApi.listWaitingQueue(new URLSearchParams({ date }));
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error al cargar cola de espera');
      return res.data;
    },
    refetchInterval: Boolean(triageEntry) ? false : 10_000,
  });

  const filteredItems = React.useMemo(() => {
    const items = queueQuery.data?.items ?? [];
    return items.filter((item) => {
      if (statusFilter && item.queueStatus !== statusFilter) return false;
      if (priorityFilter && item.priority !== priorityFilter) return false;
      return true;
    });
  }, [queueQuery.data, statusFilter, priorityFilter]);

  function openTriageModal(entry: WaitingQueueItem): void {
    setFeedback(null);
    setTriageEntry(entry);
    setWeightKg(entry.triageVitals?.weightKg ? String(entry.triageVitals.weightKg) : '');
    setHeightCm(entry.triageVitals?.heightCm ? String(entry.triageVitals.heightCm) : '');
    setTemperatureCelsius(
      entry.triageVitals?.temperatureCelsius ? String(entry.triageVitals.temperatureCelsius) : '',
    );
    setSystolicBp(
      entry.triageVitals?.systolicBpMmhg ? String(entry.triageVitals.systolicBpMmhg) : '',
    );
    setDiastolicBp(
      entry.triageVitals?.diastolicBpMmhg ? String(entry.triageVitals.diastolicBpMmhg) : '',
    );
    setHeartRate(entry.triageVitals?.heartRateBpm ? String(entry.triageVitals.heartRateBpm) : '');
    setRespiratoryRate(
      entry.triageVitals?.respiratoryRateRpm ? String(entry.triageVitals.respiratoryRateRpm) : '',
    );
    setOxygenSat(
      entry.triageVitals?.oxygenSaturationPct ? String(entry.triageVitals.oxygenSaturationPct) : '',
    );
    setTriageNotes(entry.triageVitals?.notes ?? '');
  }

  const wNum = Number.parseFloat(weightKg);
  const hNum = Number.parseFloat(heightCm);
  const tNum = Number.parseFloat(temperatureCelsius);
  const liveBmi =
    Number.isFinite(wNum) && wNum > 0 && Number.isFinite(hNum) && hNum > 0
      ? (wNum / ((hNum / 100) * (hNum / 100))).toFixed(1)
      : null;
  const canSubmitTriage =
    Number.isFinite(wNum) &&
    wNum >= 1 &&
    Number.isFinite(hNum) &&
    hNum >= 30 &&
    Number.isFinite(tNum) &&
    tNum >= 30 &&
    tNum <= 44;

  async function handleSaveTriage(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!triageEntry || !canSubmitTriage) return;
    setSavingTriage(true);
    setFeedback(null);

    const payload: Parameters<typeof clinicalApi.completeTriage>[1] = {
      weightKg: wNum,
      heightCm: hNum,
      temperatureCelsius: tNum,
      ...(systolicBp.trim() ? { systolicBpMmhg: Number.parseInt(systolicBp, 10) } : {}),
      ...(diastolicBp.trim() ? { diastolicBpMmhg: Number.parseInt(diastolicBp, 10) } : {}),
      ...(heartRate.trim() ? { heartRateBpm: Number.parseInt(heartRate, 10) } : {}),
      ...(respiratoryRate.trim()
        ? { respiratoryRateRpm: Number.parseInt(respiratoryRate, 10) }
        : {}),
      ...(oxygenSat.trim() ? { oxygenSaturationPct: Number.parseFloat(oxygenSat) } : {}),
      ...(triageNotes.trim() ? { notes: triageNotes.trim() } : {}),
    };

    const res = await clinicalApi.completeTriage(triageEntry.id, payload);
    setSavingTriage(false);

    if (!res.ok) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo guardar el triaje. Verifique los valores.',
      });
      return;
    }

    const ticket = triageEntry.ticketNumber;
    const patName = triageEntry.appointment.patient.fullName;
    setTriageEntry(null);
    setFeedback({
      variant: 'success',
      text: `Triaje guardado para ${ticket} (${patName}). El paciente ya aparece en la bandeja del médico con sus signos vitales.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['waiting-queue'] });
  }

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
              {row.original.appointment.patient.medicalRecordNumber} ·{' '}
              {row.original.appointment.specialty.name}
            </p>
          </div>
        ),
      },
      {
        id: 'doctor',
        header: 'Médico',
        accessorFn: (r) => r.appointment.doctor.fullName,
        cell: ({ row }) => <span className="text-sm">{row.original.appointment.doctor.fullName}</span>,
      },
      {
        id: 'triage',
        header: 'Signos Vitales (Triaje)',
        cell: ({ row }) => {
          const vs = row.original.triageVitals;
          if (!vs) {
            return <span className="text-xs text-amber-700">Sin registrar aún</span>;
          }
          return (
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-[#163F73]">
                Peso: {vs.weightKg ?? '—'} kg · Talla: {vs.heightCm ?? '—'} cm · Temp:{' '}
                {vs.temperatureCelsius ?? '—'} °C
              </p>
              {vs.systolicBpMmhg || vs.heartRateBpm || vs.oxygenSaturationPct ? (
                <p className="text-muted-foreground">
                  {vs.systolicBpMmhg && vs.diastolicBpMmhg
                    ? `PA ${vs.systolicBpMmhg}/${vs.diastolicBpMmhg}`
                    : ''}
                  {vs.heartRateBpm ? ` · FC ${vs.heartRateBpm}` : ''}
                  {vs.oxygenSaturationPct ? ` · SpO₂ ${vs.oxygenSaturationPct}%` : ''}
                </p>
              ) : null}
            </div>
          );
        },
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
          <Badge
            variant={
              row.original.queueStatus === 'COMPLETED' || row.original.queueStatus === 'CALLED'
                ? 'success'
                : row.original.queueStatus === 'WAITING'
                  ? 'warning'
                  : 'secondary'
            }
          >
            {QUEUE_STATUS_LABELS[row.original.queueStatus] ?? row.original.queueStatus}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Paso siguiente',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            {row.original.queueStatus === 'WAITING' ? (
              <Button
                size="sm"
                className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
                onClick={() => openTriageModal(row.original)}
              >
                <HeartPulse className="mr-1.5 h-3.5 w-3.5" />
                Registrar Triaje
              </Button>
            ) : row.original.queueStatus === 'CALLED' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Derivado al médico
              </span>
            ) : row.original.queueStatus === 'IN_ATTENTION' ? (
              <span className="text-xs font-medium text-primary">Atendiendo en consultorio</span>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  const summary = queueQuery.data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Triaje y Sala de Espera"
        title="Cola de Espera / Triaje"
        description="Registra Peso, Talla y Temperatura (mínimo obligatorio) para derivar al paciente al médico."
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
            <p className="text-xs text-muted-foreground">Pendientes / Listos</p>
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
              className="h-9 w-44"
            >
              <option value="">Todos los estados</option>
              <option value="WAITING">Pendiente de Triaje</option>
              <option value="CALLED">Listo para Médico</option>
              <option value="IN_ATTENTION">En Consulta</option>
              <option value="COMPLETED">Atendido</option>
            </Select>
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 w-40"
            >
              <option value="">Todas prioridades</option>
              <option value="URGENT">Urgente</option>
              <option value="PREFERENTIAL">Preferencial</option>
              <option value="NORMAL">Normal</option>
            </Select>
          </>
        }
        emptyTitle="Sin pacientes en cola para esta fecha"
        emptyDescription="Los pacientes registrados en Recepción aparecerán aquí listos para Triaje."
      />

      {/* Modal obligatorio de Triaje */}
      <Dialog open={Boolean(triageEntry)} onOpenChange={(o) => !o && setTriageEntry(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#163F73]">
              <Activity className="h-5 w-5 text-[#138092]" />
              Registrar Triaje — {triageEntry?.ticketNumber}
            </DialogTitle>
            <DialogDescription>
              Paciente: <strong>{triageEntry?.appointment.patient.fullName}</strong> (
              {triageEntry?.appointment.patient.medicalRecordNumber}) ·{' '}
              {triageEntry?.appointment.specialty.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSaveTriage(e)} className="space-y-4">
            {/* Mínimos obligatorios destacados */}
            <div className="rounded-lg border border-[#B8DFE4] bg-[#EDF7F8]/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                  Datos mínimos obligatorios
                </p>
                {liveBmi ? (
                  <Badge variant="default">IMC: {liveBmi}</Badge>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Peso (kg) *</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={1}
                    max={400}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Ej. 65.5"
                    className="bg-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Talla (cm) *</Label>
                  <Input
                    type="number"
                    step="0.5"
                    min={30}
                    max={260}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="Ej. 165"
                    className="bg-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Temperatura (°C) *</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={30}
                    max={44}
                    value={temperatureCelsius}
                    onChange={(e) => setTemperatureCelsius(e.target.value)}
                    placeholder="Ej. 36.6"
                    className="bg-white"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Signos vitales complementarios */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">PA Sistólica (mmHg)</Label>
                <Input
                  type="number"
                  min={40}
                  max={300}
                  value={systolicBp}
                  onChange={(e) => setSystolicBp(e.target.value)}
                  placeholder="Ej. 120"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">PA Diastólica (mmHg)</Label>
                <Input
                  type="number"
                  min={20}
                  max={200}
                  value={diastolicBp}
                  onChange={(e) => setDiastolicBp(e.target.value)}
                  placeholder="Ej. 80"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Frec. Cardíaca (lpm)</Label>
                <Input
                  type="number"
                  min={20}
                  max={260}
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  placeholder="Ej. 74"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Frec. Respiratoria (rpm)</Label>
                <Input
                  type="number"
                  min={5}
                  max={100}
                  value={respiratoryRate}
                  onChange={(e) => setRespiratoryRate(e.target.value)}
                  placeholder="Ej. 18"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Saturación SpO₂ (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={40}
                  max={100}
                  value={oxygenSat}
                  onChange={(e) => setOxygenSat(e.target.value)}
                  placeholder="Ej. 98"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Observación breve</Label>
                <Input
                  value={triageNotes}
                  onChange={(e) => setTriageNotes(e.target.value)}
                  placeholder="Opcional"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTriageEntry(null)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!canSubmitTriage || savingTriage}
                className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                {savingTriage ? 'Guardando...' : 'Guardar Triaje y Pasar a Médico'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
