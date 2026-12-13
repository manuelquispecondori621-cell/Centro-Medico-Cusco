'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  MessageCircle,
  Pencil,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  type AgendaAppointmentStatus,
  type AppointmentRecord,
  clinicalApi,
  type ConsultingRoomRecord,
  type DailyAvailabilityResponse,
  type QueuePriorityType,
} from '@/lib/clinical-api';
import { cn } from '@/lib/utils';
import { formatShortDatePe, PRIORITY_META, STATUS_META } from '../agenda-status';

interface AppointmentDetailPanelProps {
  appointment: AppointmentRecord;
  rooms: ConsultingRoomRecord[];
  onClose: () => void;
  onUpdated: (updated: AppointmentRecord) => void;
}

export function AppointmentDetailPanel({
  appointment,
  rooms,
  onClose,
  onUpdated,
}: AppointmentDetailPanelProps): React.JSX.Element {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [checkInPriority, setCheckInPriority] = React.useState<QueuePriorityType>('NORMAL');
  const [showCancelForm, setShowCancelForm] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');

  const [showEditForm, setShowEditForm] = React.useState(false);
  const [editDate, setEditDate] = React.useState(appointment.date);
  const [editRoomId, setEditRoomId] = React.useState(appointment.consultingRoom?.id ?? '');
  const [editReason, setEditReason] = React.useState(appointment.reason ?? '');
  const [editSlot, setEditSlot] = React.useState<{ startsAt: string; endsAt: string } | null>(null);
  const [editAvailability, setEditAvailability] = React.useState<DailyAvailabilityResponse | null>(
    null,
  );

  async function loadEditSlots(targetDate: string): Promise<void> {
    const res = await clinicalApi.getAvailability(
      appointment.doctor.id,
      targetDate,
      appointment.specialty.id,
    );
    if (res.ok && res.data) {
      setEditAvailability(res.data);
    }
  }

  async function handleCheckIn(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await clinicalApi.checkInAppointment(appointment.id, {
      priority: checkInPriority,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar la llegada');
      return;
    }
    setNotice(
      `Llegada registrada. Turno en cola: ${res.data.waitingQueue?.ticketNumber ?? 'asignado'}`,
    );
    onUpdated(res.data);
  }

  async function handleQuickStatus(nextStatus: AgendaAppointmentStatus): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await clinicalApi.changeAppointmentStatus(appointment.id, {
      status: nextStatus,
      version: appointment.version,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo cambiar el estado');
      return;
    }
    setNotice(`Estado actualizado a ${STATUS_META[nextStatus].label}`);
    onUpdated(res.data);
  }

  async function handleCancelSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (cancelReason.trim().length < 3) {
      setError('Debe indicar un motivo de cancelación (mínimo 3 caracteres)');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await clinicalApi.cancelAppointment(appointment.id, cancelReason.trim());
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo cancelar la cita');
      return;
    }
    setShowCancelForm(false);
    setCancelReason('');
    setNotice('Cita cancelada y horario liberado');
    onUpdated(res.data);
  }

  async function handleEditSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      reason: editReason,
      version: appointment.version,
    };
    if (editRoomId) payload['consultingRoomId'] = editRoomId;
    if (editSlot) {
      payload['startsAt'] = editSlot.startsAt;
      payload['endsAt'] = editSlot.endsAt;
    }
    const res = await clinicalApi.updateAppointment(appointment.id, payload);
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo modificar la cita');
      return;
    }
    setShowEditForm(false);
    setNotice('Cita modificada correctamente');
    onUpdated(res.data);
  }

  const statusMeta = STATUS_META[appointment.status];

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{appointment.appointmentCode}</CardTitle>
              <Badge variant="outline" className={statusMeta.badgeClass}>
                {statusMeta.label}
              </Badge>
              {appointment.waitingQueue ? (
                <Badge
                  variant="outline"
                  className={PRIORITY_META[appointment.waitingQueue.priority].badgeClass}
                >
                  Turno {appointment.waitingQueue.ticketNumber} ·{' '}
                  {PRIORITY_META[appointment.waitingQueue.priority].label}
                </Badge>
              ) : null}
            </div>
            <CardDescription className="mt-1">
              {formatShortDatePe(appointment.date)} · {appointment.startTime} -{' '}
              {appointment.endTime} ({appointment.durationMin} min)
            </CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar detalle">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-sm">
        {error ? <Alert variant="error">{error}</Alert> : null}
        {notice ? <Alert>{notice}</Alert> : null}

        <div className="grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
          <div>
            <span className="text-muted-foreground">Paciente:</span>
            <p className="font-semibold text-foreground">{appointment.patient.fullName}</p>
            <p className="text-muted-foreground">
              HC {appointment.patient.medicalRecordNumber}
              {appointment.patient.primaryIdentifier
                ? ` · ${appointment.patient.primaryIdentifier.identifierType} ${appointment.patient.primaryIdentifier.identifierNumber}`
                : ''}
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Médico / Especialidad:</span>
            <p className="font-semibold text-foreground">Dr(a). {appointment.doctor.fullName}</p>
            <p className="text-muted-foreground">
              {appointment.specialty.name}
              {appointment.consultingRoom ? ` · ${appointment.consultingRoom.name}` : ''}
            </p>
          </div>
          {appointment.reason ? (
            <div className="sm:col-span-2">
              <span className="text-muted-foreground">Motivo / Notas:</span>
              <p className="text-foreground">{appointment.reason}</p>
            </div>
          ) : null}
          {appointment.cancellationReason ? (
            <div className="sm:col-span-2 text-rose-800">
              <span className="font-semibold">Motivo de cancelación:</span>{' '}
              {appointment.cancellationReason}
            </div>
          ) : null}
        </div>

        <p className="text-[11px] text-muted-foreground">
          El estado clínico/recepción de la cita (<strong>{statusMeta.label}</strong>) es
          estrictamente independiente del estado de pago en Caja.
        </p>

        {/* Acciones de flujo de recepción */}
        <div className="space-y-2 border-t border-border pt-3">
          {appointment.status === 'PROGRAMADA' ? (
            <div className="flex flex-wrap items-end gap-2 rounded-md border border-amber-200 bg-amber-50/50 p-2.5">
              <div className="min-w-[140px] flex-1">
                <Label className="text-xs">Prioridad de cola</Label>
                <Select
                  value={checkInPriority}
                  onChange={(e) => setCheckInPriority(e.target.value as QueuePriorityType)}
                >
                  <option value="NORMAL">Normal</option>
                  <option value="PREFERENTIAL">Preferencial</option>
                  <option value="URGENT">Urgente</option>
                </Select>
              </div>
              <Button size="sm" disabled={busy} onClick={() => void handleCheckIn()}>
                <UserCheck className="h-3.5 w-3.5" />
                Registrar llegada
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {appointment.allowedNextStatuses.includes('EN_CONSULTA') ? (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void handleQuickStatus('EN_CONSULTA')}
              >
                <Clock className="h-3.5 w-3.5" />
                Pasar a consulta
              </Button>
            ) : null}

            {appointment.allowedNextStatuses.includes('ATENDIDA') ? (
              <Button size="sm" disabled={busy} onClick={() => void handleQuickStatus('ATENDIDA')}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Marcar atendida
              </Button>
            ) : null}

            {appointment.allowedNextStatuses.includes('NO_ASISTIO') ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void handleQuickStatus('NO_ASISTIO')}
              >
                No asistió
              </Button>
            ) : null}

            {appointment.status === 'PROGRAMADA' || appointment.status === 'EN_ESPERA' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  const next = !showEditForm;
                  setShowEditForm(next);
                  if (next) void loadEditSlots(editDate);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Modificar cita
              </Button>
            ) : null}

            {appointment.allowedNextStatuses.includes('CANCELADA') ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => setShowCancelForm((prev) => !prev)}
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancelar cita
              </Button>
            ) : null}
          </div>
        </div>

        {/* Formulario de modificación / reprogramación */}
        {showEditForm ? (
          <form
            onSubmit={(e) => void handleEditSubmit(e)}
            className="space-y-2.5 rounded-md border border-border bg-muted/20 p-3"
          >
            <p className="text-xs font-semibold">Modificar / Reprogramar cita</p>
            {appointment.status === 'PROGRAMADA' ? (
              <>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label className="text-xs">Nueva fecha</Label>
                    <Input
                      type="date"
                      value={editDate}
                      onChange={(e) => {
                        setEditDate(e.target.value);
                        setEditSlot(null);
                        void loadEditSlots(e.target.value);
                      }}
                    />
                  </div>
                </div>
                {editAvailability ? (
                  <div className="space-y-1">
                    <Label className="text-xs">Horarios libres ({editAvailability.date})</Label>
                    {editAvailability.isHoliday ? (
                      <p className="text-xs text-rose-700">
                        Feriado: {editAvailability.holidayName}
                      </p>
                    ) : (
                      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                        {editAvailability.slots
                          .filter((s) => s.available)
                          .map((s) => {
                            const selected = editSlot?.startsAt === s.startsAt;
                            return (
                              <button
                                key={s.startsAt}
                                type="button"
                                onClick={() =>
                                  setEditSlot({ startsAt: s.startsAt, endsAt: s.endsAt })
                                }
                                className={cn(
                                  'rounded border px-2 py-1 text-xs',
                                  selected
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card hover:bg-muted',
                                )}
                              >
                                {s.startTime}
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                ) : null}
              </>
            ) : null}

            <div>
              <Label className="text-xs">Consultorio</Label>
              <Select value={editRoomId} onChange={(e) => setEditRoomId(e.target.value)}>
                <option value="">Sin cambio / Automático</option>
                {rooms
                  .filter((r) => r.isActive)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} - {r.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <Label className="text-xs">Motivo / Observación</Label>
              <Textarea
                rows={2}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy}>
                Guardar cambios
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowEditForm(false)}
              >
                Cerrar
              </Button>
            </div>
          </form>
        ) : null}

        {/* Formulario de cancelación con motivo obligatorio */}
        {showCancelForm ? (
          <form
            onSubmit={(e) => void handleCancelSubmit(e)}
            className="space-y-2 rounded-md border border-rose-300 bg-rose-50/60 p-3"
          >
            <Label className="text-xs font-semibold text-rose-900">
              Motivo obligatorio de cancelación *
            </Label>
            <Textarea
              rows={2}
              required
              placeholder="Ej. Paciente solicita reprogramar por motivo laboral"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="destructive" disabled={busy}>
                Confirmar cancelación
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCancelForm(false)}
              >
                Volver
              </Button>
            </div>
          </form>
        ) : null}

        {/* Recordatorio WhatsApp manual (wa.me) */}
        <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              Recordatorio WhatsApp (enlace manual wa.me)
            </span>
            {appointment.whatsappReminder.eligible && appointment.whatsappReminder.waMeUrl ? (
              <a
                href={appointment.whatsappReminder.waMeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Abrir en WhatsApp
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
          {appointment.whatsappReminder.eligible ? (
            <p className="rounded bg-card p-2 text-[11px] text-muted-foreground">
              {appointment.whatsappReminder.messagePreview}
            </p>
          ) : (
            <p className="text-muted-foreground">{appointment.whatsappReminder.reason}</p>
          )}
          <p className="text-[11px] italic text-muted-foreground">
            {appointment.whatsappReminder.disclaimer}
          </p>
        </div>

        {/* Auditoría e historial de estados */}
        <div className="space-y-2 border-t border-border pt-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <History className="h-3.5 w-3.5" />
            Trazabilidad e historial de estados
          </div>
          <div className="space-y-0.5 text-[11px] text-muted-foreground">
            <p>
              Creada por: <strong>{appointment.createdBy?.fullName ?? 'Sistema'}</strong> (
              {appointment.createdBy?.username ?? '-'})
            </p>
            {appointment.updatedBy ? (
              <p>
                Última modificación: <strong>{appointment.updatedBy.fullName}</strong> (
                {appointment.updatedBy.username}) · v{appointment.version}
              </p>
            ) : null}
            {appointment.cancelledBy ? (
              <p>
                Cancelada por: <strong>{appointment.cancelledBy.fullName}</strong> (
                {appointment.cancelledBy.username})
              </p>
            ) : null}
          </div>

          {appointment.statusHistory && appointment.statusHistory.length > 0 ? (
            <ul className="space-y-1.5 pt-1">
              {appointment.statusHistory.map((h) => (
                <li
                  key={h.id}
                  className="rounded border border-border bg-card px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {h.previousStatus ? `${h.previousStatus} → ` : ''}
                      {h.newStatus}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(h.changedAt).toLocaleString('es-PE', {
                        timeZone: 'America/Lima',
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </span>
                  </div>
                  {h.reason ? <p className="text-muted-foreground">{h.reason}</p> : null}
                  {h.changedBy ? (
                    <p className="text-[10px] text-muted-foreground">
                      Por: {h.changedBy.fullName} ({h.changedBy.username})
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
