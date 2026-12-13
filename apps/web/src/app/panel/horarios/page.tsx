'use client';

import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  clinicalApi,
  type ConsultingRoomRecord,
  type DailyAvailabilityResponse,
  type DoctorRecord,
  type DoctorScheduleRecord,
  type HolidayRecord,
  type ScheduleExceptionRecord,
} from '@/lib/clinical-api';

const DAYS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
];

export default function SchedulesPage(): React.JSX.Element {
  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [rooms, setRooms] = React.useState<ConsultingRoomRecord[]>([]);
  const [schedules, setSchedules] = React.useState<DoctorScheduleRecord[]>([]);
  const [exceptions, setExceptions] = React.useState<ScheduleExceptionRecord[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayRecord[]>([]);
  const [availability, setAvailability] = React.useState<DailyAvailabilityResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [schedForm, setSchedForm] = React.useState({
    doctorId: '',
    specialtyId: '',
    consultingRoomId: '',
    dayOfWeek: '1',
    startTime: '08:00',
    endTime: '17:00',
    breakStartTime: '13:00',
    breakEndTime: '14:00',
    slotDurationMin: '20',
    validFrom: '2026-12-01',
  });

  const [roomForm, setRoomForm] = React.useState({ code: '', name: '', floor: '' });
  const [holidayForm, setHolidayForm] = React.useState({ holidayDate: '', name: '' });
  const [excForm, setExcForm] = React.useState({
    doctorId: '',
    exceptionType: 'BLOCKED',
    startsAt: '',
    endsAt: '',
    reason: '',
  });
  const [availQuery, setAvailQuery] = React.useState({ doctorId: '', date: '2026-12-21' });

  const loadAll = React.useCallback(async (): Promise<void> => {
    const [dRes, rRes, sRes, eRes, hRes] = await Promise.all([
      clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' })),
      clinicalApi.listConsultingRooms(),
      clinicalApi.listSchedules(new URLSearchParams({ isActive: 'true' })),
      clinicalApi.listExceptions(new URLSearchParams({ isActive: 'true' })),
      clinicalApi.listHolidays(),
    ]);

    if (dRes.ok && dRes.data) setDoctors(dRes.data.items);
    if (rRes.ok && rRes.data) setRooms(rRes.data);
    if (sRes.ok && sRes.data) setSchedules(sRes.data);
    if (eRes.ok && eRes.data) setExceptions(eRes.data);
    if (hRes.ok && hRes.data) setHolidays(hRes.data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const [dRes, rRes, sRes, eRes, hRes] = await Promise.all([
        clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' })),
        clinicalApi.listConsultingRooms(),
        clinicalApi.listSchedules(new URLSearchParams({ isActive: 'true' })),
        clinicalApi.listExceptions(new URLSearchParams({ isActive: 'true' })),
        clinicalApi.listHolidays(),
      ]);
      if (!active) return;
      if (dRes.ok && dRes.data) setDoctors(dRes.data.items);
      if (rRes.ok && rRes.data) setRooms(rRes.data);
      if (sRes.ok && sRes.data) setSchedules(sRes.data);
      if (eRes.ok && eRes.data) setExceptions(eRes.data);
      if (hRes.ok && hRes.data) setHolidays(hRes.data);
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedDoctor = doctors.find((d) => d.id === schedForm.doctorId);

  async function handleCreateSchedule(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await clinicalApi.createSchedule({
      doctorId: schedForm.doctorId,
      specialtyId: schedForm.specialtyId,
      ...(schedForm.consultingRoomId ? { consultingRoomId: schedForm.consultingRoomId } : {}),
      dayOfWeek: Number(schedForm.dayOfWeek),
      startTime: schedForm.startTime,
      endTime: schedForm.endTime,
      ...(schedForm.breakStartTime && schedForm.breakEndTime
        ? { breakStartTime: schedForm.breakStartTime, breakEndTime: schedForm.breakEndTime }
        : {}),
      slotDurationMin: Number(schedForm.slotDurationMin),
      validFrom: schedForm.validFrom,
    });
    if (!res.ok) {
      setError(res.error ?? 'Horario inválido o contradictorio');
      return;
    }
    setNotice('Horario médico registrado correctamente');
    await loadAll();
  }

  async function handleCreateRoom(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const res = await clinicalApi.createConsultingRoom({
      code: roomForm.code.trim(),
      name: roomForm.name.trim(),
      ...(roomForm.floor.trim() ? { floor: roomForm.floor.trim() } : {}),
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo crear el consultorio');
      return;
    }
    setRoomForm({ code: '', name: '', floor: '' });
    setNotice('Consultorio creado correctamente');
    await loadAll();
  }

  async function handleCreateHoliday(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const res = await clinicalApi.createHoliday({
      holidayDate: holidayForm.holidayDate,
      name: holidayForm.name.trim(),
      isNational: true,
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo registrar el feriado');
      return;
    }
    setHolidayForm({ holidayDate: '', name: '' });
    setNotice('Feriado registrado correctamente');
    await loadAll();
  }

  async function handleCreateException(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const res = await clinicalApi.createException({
      doctorId: excForm.doctorId,
      exceptionType: excForm.exceptionType,
      startsAt: `${excForm.startsAt}:00-05:00`,
      endsAt: `${excForm.endsAt}:00-05:00`,
      reason: excForm.reason.trim(),
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo registrar la excepción');
      return;
    }
    setExcForm({ doctorId: '', exceptionType: 'BLOCKED', startsAt: '', endsAt: '', reason: '' });
    setNotice('Excepción / bloqueo temporal registrado');
    await loadAll();
  }

  async function handleCheckAvailability(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!availQuery.doctorId || !availQuery.date) return;
    setError(null);
    const res = await clinicalApi.getAvailability(availQuery.doctorId, availQuery.date);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo calcular la disponibilidad');
      return;
    }
    setAvailability(res.data);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Horarios, Descansos, Feriados y Consultorios
        </h1>
        <p className="text-sm text-muted-foreground">
          Configuración estricta de horarios médicos con validación anti-solapamiento de médicos y
          consultorios en PostgreSQL.
        </p>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nuevo Horario Médico Regular</CardTitle>
          <CardDescription>
            Incluye duración de cita y descanso intrajornada opcional (America/Lima).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleCreateSchedule(e)}
            className="grid gap-3 md:grid-cols-4"
          >
            <div className="space-y-1">
              <Label>Médico</Label>
              <Select
                value={schedForm.doctorId}
                onChange={(e) =>
                  setSchedForm({ ...schedForm, doctorId: e.target.value, specialtyId: '' })
                }
                required
              >
                <option value="">Seleccionar...</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortCode} · {d.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Especialidad</Label>
              <Select
                value={schedForm.specialtyId}
                onChange={(e) => setSchedForm({ ...schedForm, specialtyId: e.target.value })}
                required
              >
                <option value="">Seleccionar...</option>
                {(selectedDoctor?.specialties ?? []).map((s) => (
                  <option key={s.specialtyId} value={s.specialtyId}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Consultorio</Label>
              <Select
                value={schedForm.consultingRoomId}
                onChange={(e) => setSchedForm({ ...schedForm, consultingRoomId: e.target.value })}
              >
                <option value="">Sin consultorio fijo</option>
                {rooms
                  .filter((r) => r.isActive)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Día de atención</Label>
              <Select
                value={schedForm.dayOfWeek}
                onChange={(e) => setSchedForm({ ...schedForm, dayOfWeek: e.target.value })}
              >
                {DAYS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Hora inicio</Label>
              <Input
                type="time"
                value={schedForm.startTime}
                onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Hora fin</Label>
              <Input
                type="time"
                value={schedForm.endTime}
                onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Descanso inicio (opc.)</Label>
              <Input
                type="time"
                value={schedForm.breakStartTime}
                onChange={(e) => setSchedForm({ ...schedForm, breakStartTime: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Descanso fin (opc.)</Label>
              <Input
                type="time"
                value={schedForm.breakEndTime}
                onChange={(e) => setSchedForm({ ...schedForm, breakEndTime: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Duración cita (min)</Label>
              <Input
                type="number"
                min={5}
                max={240}
                value={schedForm.slotDurationMin}
                onChange={(e) => setSchedForm({ ...schedForm, slotDurationMin: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Vigente desde</Label>
              <Input
                type="date"
                value={schedForm.validFrom}
                onChange={(e) => setSchedForm({ ...schedForm, validFrom: e.target.value })}
                required
              />
            </div>
            <div className="flex items-end md:col-span-2">
              <Button type="submit" className="w-full">
                Guardar Horario
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Día</TableHead>
            <TableHead>Médico</TableHead>
            <TableHead>Especialidad</TableHead>
            <TableHead>Consultorio</TableHead>
            <TableHead>Jornada / Descanso</TableHead>
            <TableHead>Cita</TableHead>
            <TableHead>Acción</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schedules.map((s) => (
            <TableRow key={s.id}>
              <TableCell>
                {DAYS.find((d) => d.value === s.dayOfWeek)?.label ?? s.dayOfWeek}
              </TableCell>
              <TableCell>
                {s.doctorShortCode} · {s.doctorFullName}
              </TableCell>
              <TableCell>{s.specialtyName}</TableCell>
              <TableCell>{s.consultingRoomCode ?? '—'}</TableCell>
              <TableCell className="text-xs">
                <div>
                  {s.startTime} - {s.endTime}
                </div>
                {s.breakStartTime && s.breakEndTime ? (
                  <div className="text-muted-foreground">
                    Descanso: {s.breakStartTime} - {s.breakEndTime}
                  </div>
                ) : null}
              </TableCell>
              <TableCell>{s.slotDurationMin} min</TableCell>
              <TableCell>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void clinicalApi.deactivateSchedule(s.id).then(() => loadAll())}
                >
                  Desactivar
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Consultorios ({rooms.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-2">
              <Input
                placeholder="Código (ej. CONS-101)"
                value={roomForm.code}
                onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                required
              />
              <Input
                placeholder="Nombre"
                value={roomForm.name}
                onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                required
              />
              <Input
                placeholder="Piso / Área"
                value={roomForm.floor}
                onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
              />
              <Button size="sm" type="submit" className="w-full">
                Agregar Consultorio
              </Button>
            </form>
            <ul className="space-y-1 text-xs">
              {rooms.map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded border p-1.5">
                  <span>
                    <strong>{r.code}</strong> · {r.name}
                  </span>
                  <Badge variant={r.isActive ? 'success' : 'warning'}>
                    {r.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Excepciones y Bloqueos ({exceptions.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={(e) => void handleCreateException(e)} className="space-y-2">
              <Select
                value={excForm.doctorId}
                onChange={(e) => setExcForm({ ...excForm, doctorId: e.target.value })}
                required
              >
                <option value="">Médico...</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortCode} · {d.fullName}
                  </option>
                ))}
              </Select>
              <Select
                value={excForm.exceptionType}
                onChange={(e) => setExcForm({ ...excForm, exceptionType: e.target.value })}
              >
                <option value="BLOCKED">Bloqueo temporal</option>
                <option value="VACATION">Vacaciones</option>
                <option value="MEDICAL_LEAVE">Descanso médico</option>
                <option value="EXTRA_SHIFT">Turno extra</option>
              </Select>
              <Input
                type="datetime-local"
                value={excForm.startsAt}
                onChange={(e) => setExcForm({ ...excForm, startsAt: e.target.value })}
                required
              />
              <Input
                type="datetime-local"
                value={excForm.endsAt}
                onChange={(e) => setExcForm({ ...excForm, endsAt: e.target.value })}
                required
              />
              <Input
                placeholder="Motivo"
                value={excForm.reason}
                onChange={(e) => setExcForm({ ...excForm, reason: e.target.value })}
                required
              />
              <Button size="sm" type="submit" className="w-full">
                Registrar Excepción
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Feriados ({holidays.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={(e) => void handleCreateHoliday(e)} className="space-y-2">
              <Input
                type="date"
                value={holidayForm.holidayDate}
                onChange={(e) => setHolidayForm({ ...holidayForm, holidayDate: e.target.value })}
                required
              />
              <Input
                placeholder="Nombre del feriado"
                value={holidayForm.name}
                onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                required
              />
              <Button size="sm" type="submit" className="w-full">
                Registrar Feriado
              </Button>
            </form>
            <ul className="space-y-1 text-xs">
              {holidays.map((h) => (
                <li key={h.id} className="flex items-center justify-between rounded border p-1.5">
                  <span>
                    <strong>{h.holidayDate}</strong> · {h.name}
                  </span>
                  <Badge variant={h.isActive ? 'default' : 'outline'}>
                    {h.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Vista Previa de Disponibilidad Diaria (America/Lima)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={(e) => void handleCheckAvailability(e)} className="flex flex-wrap gap-2">
            <Select
              value={availQuery.doctorId}
              onChange={(e) => setAvailQuery({ ...availQuery, doctorId: e.target.value })}
              className="max-w-xs"
              required
            >
              <option value="">Seleccionar médico...</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortCode} · {d.fullName}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              value={availQuery.date}
              onChange={(e) => setAvailQuery({ ...availQuery, date: e.target.value })}
              className="max-w-xs"
              required
            />
            <Button type="submit" variant="secondary">
              Consultar Cupos
            </Button>
          </form>

          {availability ? (
            availability.isHoliday ? (
              <Alert variant="info">
                Feriado registrado ({availability.holidayName}): no se generan cupos regulares.
              </Alert>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availability.slots.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    Sin horarios configurados para esa fecha.
                  </span>
                ) : (
                  availability.slots.map((slot) => (
                    <Badge
                      key={`${slot.startTime}-${slot.endTime}`}
                      variant={slot.available ? 'success' : 'warning'}
                    >
                      {slot.startTime}-{slot.endTime}
                      {slot.blockedReason ? ` (${slot.blockedReason})` : ''}
                    </Badge>
                  ))
                )}
              </div>
            )
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
