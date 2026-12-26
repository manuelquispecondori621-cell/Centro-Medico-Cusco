'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, CheckCircle2, Clock3, HeartPulse, RefreshCw, Stethoscope } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { type WaitingQueueItem, clinicalApi } from '@/lib/clinical-api';
import { getTodayLimaDate, PRIORITY_META } from '../agenda/agenda-status';

export default function TriagePage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [date, setDate] = React.useState(() => getTodayLimaDate());
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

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

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });

  const canOpenConsultorio = Boolean(
    meQuery.data?.permissions.includes('consultations.write'),
  );

  const queueQuery = useQuery({
    queryKey: ['waiting-queue', date],
    queryFn: async () => {
      const res = await clinicalApi.listWaitingQueue(new URLSearchParams({ date }));
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error al cargar lista de triaje');
      return res.data;
    },
    refetchInterval: Boolean(triageEntry) ? false : 10_000,
  });

  const allItems = queueQuery.data?.items ?? [];
  const pendingTriage = allItems.filter((i) => i.queueStatus === 'WAITING');
  const completedTriage = allItems.filter(
    (i) =>
      i.queueStatus === 'CALLED' ||
      i.queueStatus === 'IN_ATTENTION' ||
      i.queueStatus === 'COMPLETED',
  );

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
      text: `Triaje completado para ${ticket} (${patName}). Ya está listo en Consultorio Médico con sus signos vitales precargados.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['waiting-queue'] });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluación Inicial de Signos Vitales"
        title="Triaje"
        description="Registra los signos vitales del paciente (Peso, Talla y Temperatura obligatorios) antes de pasar a consulta médica."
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
            {canOpenConsultorio ? (
              <Button size="sm" variant="outline" asChild>
                <Link href="/panel/medico">
                  <Stethoscope className="mr-1.5 h-4 w-4" />
                  Ir a Consultorio
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {queueQuery.error ? (
        <Alert variant="error">
          {queueQuery.error instanceof Error ? queueQuery.error.message : 'Error al cargar triaje'}
        </Alert>
      ) : null}

      {/* PENDIENTES DE TRIAJE */}
      <Card className="border-amber-200/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-[#163F73]">
                <HeartPulse className="h-4 w-4 text-amber-600" />
                Pendientes de Triaje ({pendingTriage.length})
              </CardTitle>
              <CardDescription>
                Pacientes ingresados en Recepción que aún necesitan toma de signos vitales.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pendingTriage.length === 0 ? (
            <EmptyState
              icon={HeartPulse}
              title="No hay pacientes pendientes de triaje"
              description="Cuando Recepción registre un paciente, aparecerá aquí automáticamente."
            />
          ) : (
            <div className="divide-y divide-border">
              {pendingTriage.map((item) => {
                const prio = PRIORITY_META[item.priority];
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#163F73]">
                          {item.ticketNumber}
                        </span>
                        <span className="font-semibold text-foreground">
                          {item.appointment.patient.fullName}
                        </span>
                        <Badge
                          variant={
                            item.priority === 'URGENT'
                              ? 'warning'
                              : item.priority === 'PREFERENTIAL'
                                ? 'default'
                                : 'outline'
                          }
                        >
                          {prio?.label ?? item.priority}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {item.appointment.patient.medicalRecordNumber} ·{' '}
                        {item.appointment.specialty.name} · Médico:{' '}
                        {item.appointment.doctor.fullName}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
                      onClick={() => openTriageModal(item)}
                    >
                      <HeartPulse className="mr-1.5 h-4 w-4" />
                      Tomar Signos Vitales
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* TRIAJE COMPLETADO HOY */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Triaje Completado Hoy ({completedTriage.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {completedTriage.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Aún no se ha completado ningún triaje en esta fecha.
            </p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {completedTriage.map((item) => {
                const vs = item.triageVitals;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#163F73]">
                          {item.ticketNumber}
                        </span>
                        <span className="font-medium">{item.appointment.patient.fullName}</span>
                        <Badge
                          variant={item.queueStatus === 'COMPLETED' ? 'success' : 'secondary'}
                        >
                          {item.queueStatus === 'CALLED'
                            ? 'Listo para Médico'
                            : item.queueStatus === 'IN_ATTENTION'
                              ? 'En Consulta'
                              : 'Atendido'}
                        </Badge>
                      </div>
                      {vs ? (
                        <p className="text-xs text-muted-foreground">
                          Peso: <strong>{vs.weightKg ?? '—'} kg</strong> · Talla:{' '}
                          <strong>{vs.heightCm ?? '—'} cm</strong>
                          {vs.bmi ? ` (IMC ${vs.bmi})` : ''} · Temp:{' '}
                          <strong>{vs.temperatureCelsius ?? '—'} °C</strong>
                          {vs.systolicBpMmhg && vs.diastolicBpMmhg
                            ? ` · PA ${vs.systolicBpMmhg}/${vs.diastolicBpMmhg}`
                            : ''}
                          {vs.heartRateBpm ? ` · FC ${vs.heartRateBpm}` : ''}
                          {vs.oxygenSaturationPct ? ` · SpO₂ ${vs.oxygenSaturationPct}%` : ''}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" asChild>
                        <Link
                          href={`/panel/historia-clinica?patientId=${item.appointment.patient.id}`}
                        >
                          Historia
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const res = await clinicalApi.downloadBlankRecordPdf(item.appointment.id);
                          if (res.ok && res.data) {
                            const url = URL.createObjectURL(res.data);
                            window.open(url, '_blank', 'noopener,noreferrer');
                            setTimeout(() => URL.revokeObjectURL(url), 60_000);
                          }
                        }}
                      >
                        HC en blanco
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const res = await clinicalApi.downloadBlankPrescriptionPdf(
                            item.appointment.id,
                          );
                          if (res.ok && res.data) {
                            const url = URL.createObjectURL(res.data);
                            window.open(url, '_blank', 'noopener,noreferrer');
                            setTimeout(() => URL.revokeObjectURL(url), 60_000);
                          }
                        }}
                      >
                        Receta a mano
                      </Button>
                      {canOpenConsultorio && item.queueStatus === 'CALLED' ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link href="/panel/medico">
                            <Stethoscope className="mr-1.5 h-3.5 w-3.5" />
                            Atender en Consultorio
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal obligatorio de Signos Vitales de Triaje */}
      <Dialog open={Boolean(triageEntry)} onOpenChange={(o) => !o && setTriageEntry(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#163F73]">
              <Activity className="h-5 w-5 text-[#138092]" />
              Triaje — {triageEntry?.ticketNumber}
            </DialogTitle>
            <DialogDescription>
              Paciente: <strong>{triageEntry?.appointment.patient.fullName}</strong> (
              {triageEntry?.appointment.patient.medicalRecordNumber}) ·{' '}
              {triageEntry?.appointment.specialty.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSaveTriage(e)} className="space-y-4">
            <div className="space-y-3 rounded-lg border border-[#B8DFE4] bg-[#EDF7F8]/60 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                  Datos mínimos obligatorios
                </p>
                {liveBmi ? <Badge variant="default">IMC: {liveBmi}</Badge> : null}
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
