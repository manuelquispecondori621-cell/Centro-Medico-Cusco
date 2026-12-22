'use client';

import * as React from 'react';
import {
  Building2,
  Calendar as CalendarIcon,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Edit3,
  List,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  clinicalApi,
  type ConsultingRoomRecord,
  type DailyAvailabilityResponse,
  type DoctorRecord,
  type DoctorScheduleRecord,
  type HolidayRecord,
  type ScheduleExceptionRecord,
} from '@/lib/clinical-api';
import { cn } from '@/lib/utils';

const DAYS = [
  { value: 1, short: 'Lun', label: 'Lunes' },
  { value: 2, short: 'Mar', label: 'Martes' },
  { value: 3, short: 'Mié', label: 'Miércoles' },
  { value: 4, short: 'Jue', label: 'Jueves' },
  { value: 5, short: 'Vie', label: 'Viernes' },
  { value: 6, short: 'Sáb', label: 'Sábado' },
  { value: 7, short: 'Dom', label: 'Domingo' },
] as const;

const SHIFT_PRESETS = [
  {
    id: 'morning',
    label: 'Mañana (08:00–13:00)',
    startTime: '08:00',
    endTime: '13:00',
    breakStartTime: '',
    breakEndTime: '',
  },
  {
    id: 'afternoon',
    label: 'Tarde (14:00–20:00)',
    startTime: '14:00',
    endTime: '20:00',
    breakStartTime: '',
    breakEndTime: '',
  },
  {
    id: 'full',
    label: 'Jornada completa (08:00–17:00)',
    startTime: '08:00',
    endTime: '17:00',
    breakStartTime: '13:00',
    breakEndTime: '14:00',
  },
  {
    id: 'extended',
    label: 'Extendida (08:00–19:00)',
    startTime: '08:00',
    endTime: '19:00',
    breakStartTime: '13:00',
    breakEndTime: '14:30',
  },
] as const;

const SLOT_DURATION_PRESETS = [15, 20, 30, 45, 60] as const;

const DOCTOR_PALETTES = [
  {
    bg: 'bg-[#EEF4FA] hover:bg-[#E2EDF8]',
    border: 'border-l-[#163F73] border-[#163F73]/25',
    title: 'text-[#163F73]',
    dot: 'bg-[#163F73]',
    chip: 'bg-[#163F73] text-white',
  },
  {
    bg: 'bg-[#EDF7F8] hover:bg-[#DFF1F3]',
    border: 'border-l-[#138092] border-[#138092]/30',
    title: 'text-[#0E5E6C]',
    dot: 'bg-[#138092]',
    chip: 'bg-[#138092] text-white',
  },
  {
    bg: 'bg-amber-50/90 hover:bg-amber-100/80',
    border: 'border-l-amber-600 border-amber-300',
    title: 'text-amber-900',
    dot: 'bg-amber-600',
    chip: 'bg-amber-600 text-white',
  },
  {
    bg: 'bg-indigo-50/90 hover:bg-indigo-100/80',
    border: 'border-l-indigo-600 border-indigo-200',
    title: 'text-indigo-900',
    dot: 'bg-indigo-600',
    chip: 'bg-indigo-600 text-white',
  },
  {
    bg: 'bg-emerald-50/90 hover:bg-emerald-100/80',
    border: 'border-l-emerald-600 border-emerald-200',
    title: 'text-emerald-900',
    dot: 'bg-emerald-600',
    chip: 'bg-emerald-600 text-white',
  },
  {
    bg: 'bg-rose-50/90 hover:bg-rose-100/80',
    border: 'border-l-rose-600 border-rose-200',
    title: 'text-rose-900',
    dot: 'bg-rose-600',
    chip: 'bg-rose-600 text-white',
  },
];

const CALENDAR_START_HOUR = 7;
const CALENDAR_END_HOUR = 21;
const HOUR_HEIGHT_PX = 60;
const HOURS = Array.from(
  { length: CALENDAR_END_HOUR - CALENDAR_START_HOUR },
  (_, idx) => CALENDAR_START_HOUR + idx,
);

function getTodayLimaIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

function getMondayOfIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const jsDay = dt.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function formatShortDateEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function computeOverlapColumns(
  daySchedules: DoctorScheduleRecord[],
): Map<string, { col: number; totalCols: number }> {
  const sorted = [...daySchedules].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  );
  const result = new Map<string, { col: number; totalCols: number }>();

  let group: DoctorScheduleRecord[] = [];
  let groupEnd = -1;

  const flushGroup = (): void => {
    if (group.length === 0) return;
    const colEnds: number[] = [];
    const assigned: Array<{ id: string; col: number }> = [];

    for (const item of group) {
      const start = timeToMinutes(item.startTime);
      const end = timeToMinutes(item.endTime);
      let col = colEnds.findIndex((cEnd) => cEnd <= start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(end);
      } else {
        colEnds[col] = end;
      }
      assigned.push({ id: item.id, col });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const entry of assigned) {
      result.set(entry.id, { col: entry.col, totalCols });
    }
  };

  for (const item of sorted) {
    const start = timeToMinutes(item.startTime);
    const end = timeToMinutes(item.endTime);
    if (group.length > 0 && start >= groupEnd) {
      flushGroup();
      group = [];
      groupEnd = -1;
    }
    group.push(item);
    groupEnd = Math.max(groupEnd, end);
  }
  flushGroup();

  return result;
}

const EXCEPTION_LABELS: Record<
  string,
  { label: string; badge: 'warning' | 'secondary' | 'outline' | 'success' }
> = {
  BLOCKED: { label: 'Bloqueo', badge: 'warning' },
  VACATION: { label: 'Vacaciones', badge: 'secondary' },
  MEDICAL_LEAVE: { label: 'Descanso médico', badge: 'outline' },
  EXTRA_SHIFT: { label: 'Turno extra', badge: 'success' },
};

export default function SchedulesPage(): React.JSX.Element {
  const todayIso = React.useMemo(() => getTodayLimaIso(), []);

  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [rooms, setRooms] = React.useState<ConsultingRoomRecord[]>([]);
  const [schedules, setSchedules] = React.useState<DoctorScheduleRecord[]>([]);
  const [exceptions, setExceptions] = React.useState<ScheduleExceptionRecord[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayRecord[]>([]);
  const [availability, setAvailability] = React.useState<DailyAvailabilityResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Calendar filters & week navigation
  const [weekStart, setWeekStart] = React.useState<string>(() => getMondayOfIsoDate(getTodayLimaIso()));
  const [filterDoctorId, setFilterDoctorId] = React.useState<string>('');
  const [filterRoomId, setFilterRoomId] = React.useState<string>('');

  // Create batch modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [batchForm, setBatchForm] = React.useState({
    doctorId: '',
    specialtyId: '',
    consultingRoomId: '',
    daysOfWeek: [1, 2, 3, 4, 5] as number[],
    startTime: '08:00',
    endTime: '17:00',
    breakStartTime: '13:00',
    breakEndTime: '14:00',
    slotDurationMin: '20',
    validFrom: todayIso,
    validTo: '',
  });

  // Edit single schedule modal state
  const [editingSchedule, setEditingSchedule] = React.useState<DoctorScheduleRecord | null>(null);
  const [editForm, setEditForm] = React.useState({
    consultingRoomId: '',
    dayOfWeek: '1',
    startTime: '08:00',
    endTime: '17:00',
    breakStartTime: '',
    breakEndTime: '',
    slotDurationMin: '20',
    validFrom: todayIso,
    validTo: '',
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
  const [availQuery, setAvailQuery] = React.useState({ doctorId: '', date: todayIso });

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
    setLoading(false);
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
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const doctorColorIndex = React.useMemo(() => {
    const map = new Map<string, number>();
    doctors.forEach((doc, idx) => {
      map.set(doc.id, idx % DOCTOR_PALETTES.length);
    });
    return map;
  }, [doctors]);

  const weekDates = React.useMemo(
    () =>
      DAYS.map((day, index) => ({
        ...day,
        isoDate: addDaysToIso(weekStart, index),
      })),
    [weekStart],
  );

  const holidayByDate = React.useMemo(() => {
    const map = new Map<string, HolidayRecord>();
    for (const h of holidays) {
      if (h.isActive) {
        map.set(h.holidayDate, h);
      }
    }
    return map;
  }, [holidays]);

  const filteredSchedules = React.useMemo(
    () =>
      schedules.filter((s) => {
        if (filterDoctorId && s.doctorId !== filterDoctorId) return false;
        if (filterRoomId && s.consultingRoomId !== filterRoomId) return false;
        return true;
      }),
    [schedules, filterDoctorId, filterRoomId],
  );

  const selectedDoctor = doctors.find((d) => d.id === batchForm.doctorId);

  function openCreateModal(prefill?: { dayOfWeek?: number; startTime?: string }): void {
    setError(null);
    setNotice(null);
    const defaultDoctorId = filterDoctorId || batchForm.doctorId;
    const matchedDoc = doctors.find((d) => d.id === defaultDoctorId);
    const autoSpecId =
      matchedDoc && matchedDoc.specialties.length === 1
        ? (matchedDoc.specialties[0]?.specialtyId ?? '')
        : '';

    let nextStart = batchForm.startTime;
    let nextEnd = batchForm.endTime;
    let nextBreakStart = batchForm.breakStartTime;
    let nextBreakEnd = batchForm.breakEndTime;

    if (prefill?.startTime) {
      nextStart = prefill.startTime;
      const startHour = Number(prefill.startTime.slice(0, 2));
      const endHour = Math.min(21, startHour + 4);
      nextEnd = `${String(endHour).padStart(2, '0')}:00`;
      nextBreakStart = '';
      nextBreakEnd = '';
    }

    setBatchForm((prev) => ({
      ...prev,
      doctorId: defaultDoctorId,
      specialtyId: defaultDoctorId === prev.doctorId ? prev.specialtyId || autoSpecId : autoSpecId,
      consultingRoomId: filterRoomId || prev.consultingRoomId,
      daysOfWeek: prefill?.dayOfWeek ? [prefill.dayOfWeek] : prev.daysOfWeek.length ? prev.daysOfWeek : [1, 2, 3, 4, 5],
      startTime: nextStart,
      endTime: nextEnd,
      breakStartTime: nextBreakStart,
      breakEndTime: nextBreakEnd,
      validFrom: prev.validFrom || todayIso,
    }));
    setCreateOpen(true);
  }

  function openEditModal(schedule: DoctorScheduleRecord): void {
    setError(null);
    setNotice(null);
    setEditingSchedule(schedule);
    setEditForm({
      consultingRoomId: schedule.consultingRoomId ?? '',
      dayOfWeek: String(schedule.dayOfWeek),
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      breakStartTime: schedule.breakStartTime ?? '',
      breakEndTime: schedule.breakEndTime ?? '',
      slotDurationMin: String(schedule.slotDurationMin),
      validFrom: schedule.validFrom,
      validTo: schedule.validTo ?? '',
    });
  }

  function toggleDayInBatch(dayValue: number): void {
    setBatchForm((prev) => {
      const exists = prev.daysOfWeek.includes(dayValue);
      const nextDays = exists
        ? prev.daysOfWeek.filter((d) => d !== dayValue)
        : [...prev.daysOfWeek, dayValue].sort((a, b) => a - b);
      return { ...prev, daysOfWeek: nextDays };
    });
  }

  async function handleCreateBatch(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (batchForm.daysOfWeek.length === 0) {
      setError('Seleccione al menos un día en el calendario semanal.');
      return;
    }

    setSaving(true);
    const res = await clinicalApi.createScheduleBatch({
      doctorId: batchForm.doctorId,
      specialtyId: batchForm.specialtyId,
      ...(batchForm.consultingRoomId ? { consultingRoomId: batchForm.consultingRoomId } : {}),
      daysOfWeek: batchForm.daysOfWeek,
      startTime: batchForm.startTime,
      endTime: batchForm.endTime,
      ...(batchForm.breakStartTime && batchForm.breakEndTime
        ? { breakStartTime: batchForm.breakStartTime, breakEndTime: batchForm.breakEndTime }
        : {}),
      slotDurationMin: Number(batchForm.slotDurationMin),
      validFrom: batchForm.validFrom,
      ...(batchForm.validTo ? { validTo: batchForm.validTo } : {}),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? 'Horario inválido o en conflicto con otro turno/consultorio');
      return;
    }

    const count = res.data?.createdCount ?? batchForm.daysOfWeek.length;
    setCreateOpen(false);
    setNotice(
      count === 1
        ? 'Horario médico registrado correctamente en el calendario.'
        : `${count} bloques de horario asignados correctamente en el calendario semanal.`,
    );
    await loadAll();
  }

  async function handleUpdateSchedule(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!editingSchedule) return;
    setError(null);
    setNotice(null);
    setSaving(true);

    const res = await clinicalApi.updateSchedule(editingSchedule.id, {
      consultingRoomId: editForm.consultingRoomId || null,
      dayOfWeek: Number(editForm.dayOfWeek),
      startTime: editForm.startTime,
      endTime: editForm.endTime,
      breakStartTime: editForm.breakStartTime || null,
      breakEndTime: editForm.breakEndTime || null,
      slotDurationMin: Number(editForm.slotDurationMin),
      validFrom: editForm.validFrom,
      validTo: editForm.validTo || null,
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? 'No se pudo actualizar el horario seleccionado');
      return;
    }

    setEditingSchedule(null);
    setNotice('Horario actualizado correctamente.');
    await loadAll();
  }

  async function handleDeactivateSchedule(id: string): Promise<void> {
    setError(null);
    setNotice(null);
    const res = await clinicalApi.deactivateSchedule(id);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo desactivar el horario');
      return;
    }
    if (editingSchedule?.id === id) {
      setEditingSchedule(null);
    }
    setNotice('Horario desactivado del calendario.');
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
    setNotice('Consultorio creado correctamente.');
    await loadAll();
  }

  async function handleToggleRoomStatus(room: ConsultingRoomRecord): Promise<void> {
    setError(null);
    const res = await clinicalApi.updateConsultingRoomStatus(room.id, !room.isActive);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo actualizar el estado del consultorio');
      return;
    }
    setNotice(
      !room.isActive
        ? `Consultorio ${room.code} activado.`
        : `Consultorio ${room.code} desactivado.`,
    );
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
    setNotice('Feriado registrado correctamente.');
    await loadAll();
  }

  async function handleToggleHoliday(holiday: HolidayRecord): Promise<void> {
    setError(null);
    const res = await clinicalApi.updateHoliday(holiday.id, { isActive: !holiday.isActive });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo actualizar el feriado');
      return;
    }
    setNotice('Estado del feriado actualizado.');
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
    setNotice('Excepción / bloqueo temporal registrado.');
    await loadAll();
  }

  async function handleDeactivateException(id: string): Promise<void> {
    setError(null);
    const res = await clinicalApi.deactivateException(id);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo desactivar la excepción');
      return;
    }
    setNotice('Excepción desactivada correctamente.');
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

  const activeDoctorsWithSchedules = React.useMemo(
    () => new Set(schedules.map((s) => s.doctorId)).size,
    [schedules],
  );

  const activeRoomsCount = React.useMemo(
    () => rooms.filter((r) => r.isActive).length,
    [rooms],
  );

  const exceptionsForWeekDay = React.useCallback(
    (isoDate: string): ScheduleExceptionRecord[] => {
      return exceptions.filter((ex) => {
        if (filterDoctorId && ex.doctorId !== filterDoctorId) return false;
        const startDate = ex.startsAt.slice(0, 10);
        const endDate = ex.endsAt.slice(0, 10);
        return isoDate >= startDate && isoDate <= endDate;
      });
    },
    [exceptions, filterDoctorId],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#123D67]">
            Horarios, Calendario y Consultorios
          </h1>
          <p className="text-sm text-muted-foreground">
            Asigne turnos semanales en bloque, visualice descansos, consultorios, feriados y
            bloqueos en un calendario interactivo (America/Lima).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => openCreateModal()} className="gap-2">
            <Plus className="h-4 w-4" />
            Asignar Horario Semanal
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Bloques activos</p>
              <p className="text-2xl font-bold text-[#123D67]">{schedules.length}</p>
            </div>
            <div className="rounded-lg bg-[#123D67]/10 p-2.5 text-[#123D67]">
              <CalendarClock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Médicos programados</p>
              <p className="text-2xl font-bold text-[#239E9C]">
                {activeDoctorsWithSchedules}{' '}
                <span className="text-xs font-normal text-muted-foreground">/ {doctors.length}</span>
              </p>
            </div>
            <div className="rounded-lg bg-[#239E9C]/10 p-2.5 text-[#239E9C]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Consultorios activos</p>
              <p className="text-2xl font-bold text-foreground">{activeRoomsCount}</p>
            </div>
            <div className="rounded-lg bg-amber-100 p-2.5 text-amber-700">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Excepciones / Feriados</p>
              <p className="text-2xl font-bold text-foreground">
                {exceptions.length} <span className="text-xs font-normal text-muted-foreground">/ {holidays.filter((h) => h.isActive).length}</span>
              </p>
            </div>
            <div className="rounded-lg bg-rose-100 p-2.5 text-rose-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <Tabs defaultValue="calendar">
        <TabsList>
          <TabsTrigger value="calendar">
            <CalendarIcon className="h-4 w-4" />
            Calendario Semanal
          </TabsTrigger>
          <TabsTrigger value="list">
            <List className="h-4 w-4" />
            Lista ({filteredSchedules.length})
          </TabsTrigger>
          <TabsTrigger value="rooms">
            <Building2 className="h-4 w-4" />
            Consultorios ({rooms.length})
          </TabsTrigger>
          <TabsTrigger value="exceptions">
            <ShieldAlert className="h-4 w-4" />
            Excepciones y Feriados
          </TabsTrigger>
          <TabsTrigger value="availability">
            <Clock className="h-4 w-4" />
            Disponibilidad (Cupos)
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: INTERACTIVE WEEKLY CALENDAR */}
        <TabsContent value="calendar" className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={filterDoctorId}
                  onChange={(e) => setFilterDoctorId(e.target.value)}
                  className="w-56"
                  aria-label="Filtrar por médico"
                >
                  <option value="">Todos los médicos</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.shortCode} · {d.fullName}
                    </option>
                  ))}
                </Select>
                <Select
                  value={filterRoomId}
                  onChange={(e) => setFilterRoomId(e.target.value)}
                  className="w-48"
                  aria-label="Filtrar por consultorio"
                >
                  <option value="">Todos los consultorios</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </Select>
                {(filterDoctorId || filterRoomId) ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterDoctorId('');
                      setFilterRoomId('');
                    }}
                  >
                    Limpiar filtros
                  </Button>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekStart((w) => addDaysToIso(w, -7))}
                  title="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekStart(getMondayOfIsoDate(todayIso))}
                >
                  Hoy
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekStart((w) => addDaysToIso(w, 7))}
                  title="Semana siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <span className="ml-2 text-xs font-medium text-muted-foreground">
                  {formatShortDateEs(weekStart)} — {formatShortDateEs(addDaysToIso(weekStart, 6))}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden border-[#D6E1E8] shadow-sm">
            <CardHeader className="border-b border-[#D6E1E8] bg-[#F7FAFC] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold text-[#163F73]">
                    Grilla Horaria Semanal (07:00 – 21:00)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Haga clic en una franja vacía para asignar un turno o en un bloque para editarlo.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-3 w-5 rounded-sm border border-slate-300"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(-45deg, rgba(100,116,139,0.22), rgba(100,116,139,0.22) 3px, rgba(255,255,255,0.85) 3px, rgba(255,255,255,0.85) 6px)',
                      }}
                    />
                    Descanso / refrigerio
                  </span>
                </div>
              </div>

              {/* Leyenda interactiva por médico */}
              {doctors.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#E7EEF3] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setFilterDoctorId('')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                      !filterDoctorId
                        ? 'border-[#163F73] bg-[#163F73] text-white'
                        : 'border-[#D6E1E8] bg-white text-[#536778] hover:bg-slate-50',
                    )}
                  >
                    Todos ({doctors.length})
                  </button>
                  {doctors.map((doc) => {
                    const pal =
                      DOCTOR_PALETTES[doctorColorIndex.get(doc.id) ?? 0] ?? DOCTOR_PALETTES[0]!;
                    const selected = filterDoctorId === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setFilterDoctorId(selected ? '' : doc.id)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                          selected
                            ? 'border-[#163F73] bg-[#163F73] text-white shadow-xs'
                            : 'border-[#D6E1E8] bg-white text-[#142638] hover:bg-slate-50',
                        )}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            selected ? 'bg-white' : pal.dot,
                          )}
                        />
                        <span className="font-semibold">{doc.shortCode}</span>
                        <span className={cn('hidden sm:inline', selected ? 'text-white/85' : 'text-muted-foreground')}>
                          {doc.fullName.split(' ').slice(0, 2).join(' ')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </CardHeader>

            <div className="max-h-[660px] overflow-auto">
              <div className="min-w-[920px]">
                {/* Day Headers (Sticky) */}
                <div className="sticky top-0 z-30 grid grid-cols-[68px_repeat(7,minmax(0,1fr))] border-b border-[#D6E1E8] bg-white/95 backdrop-blur-sm">
                  <div className="flex items-center justify-center border-r border-[#E7EEF3] p-2 text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                    Hora
                  </div>
                  {weekDates.map((day) => {
                    const isToday = day.isoDate === todayIso;
                    const holiday = holidayByDate.get(day.isoDate);
                    const dayCount = filteredSchedules.filter(
                      (s) => s.dayOfWeek === day.value,
                    ).length;
                    const dayExceptions = exceptionsForWeekDay(day.isoDate);
                    const dayNum = day.isoDate.slice(8, 10);

                    return (
                      <div
                        key={day.value}
                        className={cn(
                          'border-r border-[#E7EEF3] px-2 py-2.5 text-center last:border-r-0',
                          isToday && 'bg-[#EDF7F8]',
                          holiday && 'bg-rose-50/80',
                        )}
                      >
                        <p
                          className={cn(
                            'text-[10.5px] font-bold uppercase tracking-wider',
                            isToday ? 'text-[#138092]' : 'text-[#7A8D9C]',
                          )}
                        >
                          {day.short}
                        </p>
                        <div className="mt-0.5 flex items-center justify-center">
                          <span
                            className={cn(
                              'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                              isToday
                                ? 'bg-[#138092] text-white shadow-xs'
                                : 'text-[#142638]',
                            )}
                          >
                            {dayNum}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                          <span
                            className={cn(
                              'rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold',
                              dayCount > 0
                                ? 'bg-[#163F73]/10 text-[#163F73]'
                                : 'bg-slate-100 text-slate-400',
                            )}
                          >
                            {dayCount} {dayCount === 1 ? 'turno' : 'turnos'}
                          </span>
                          {holiday ? (
                            <Badge variant="warning" className="border-rose-200 bg-rose-50 text-[9.5px] text-rose-800" title={holiday.name}>
                              Feriado
                            </Badge>
                          ) : null}
                          {dayExceptions.length > 0 ? (
                            <Badge variant="warning" className="text-[9.5px]">
                              {dayExceptions.length} exc.
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Timeline Body */}
                <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))] bg-white">
                  {/* Time Axis */}
                  <div className="border-r border-[#E7EEF3] bg-[#F7FAFC]/70">
                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        className="flex items-start justify-end border-b border-[#E7EEF3] pr-2.5 pt-1 text-[11px] font-semibold tabular-nums text-[#536778]"
                      >
                        {formatHourLabel(hour)}
                      </div>
                    ))}
                  </div>

                  {/* 7 Day Columns */}
                  {weekDates.map((day) => {
                    const holiday = holidayByDate.get(day.isoDate);
                    const daySchedules = filteredSchedules.filter((s) => {
                      if (s.dayOfWeek !== day.value) return false;
                      if (s.validFrom > day.isoDate) return false;
                      if (s.validTo && s.validTo < day.isoDate) return false;
                      return true;
                    });
                    const layoutMap = computeOverlapColumns(daySchedules);
                    const dayExceptions = exceptionsForWeekDay(day.isoDate);

                    return (
                      <div
                        key={day.value}
                        className={cn(
                          'relative border-r border-[#E7EEF3] last:border-r-0',
                          day.isoDate === todayIso && 'bg-[#EDF7F8]/35',
                          holiday && 'bg-rose-50/40',
                        )}
                      >
                        {/* Clickable Empty Hour Cells (with subtle 30-min guide line) */}
                        {HOURS.map((hour) => (
                          <button
                            key={hour}
                            type="button"
                            onClick={() =>
                              openCreateModal({
                                dayOfWeek: day.value,
                                startTime: formatHourLabel(hour),
                              })
                            }
                            style={{ height: `${HOUR_HEIGHT_PX}px` }}
                            className="group relative block w-full border-b border-[#E7EEF3] text-left transition-colors hover:bg-[#138092]/8"
                            title={`Asignar horario el ${day.label} desde ${formatHourLabel(hour)}`}
                          >
                            <span className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/70" />
                            <span className="relative z-10 hidden pl-1.5 pt-1 text-[10px] font-semibold text-[#138092] group-hover:inline-block">
                              + {formatHourLabel(hour)}
                            </span>
                          </button>
                        ))}

                        {/* Holiday Banner Overlay */}
                        {holiday ? (
                          <div className="pointer-events-none absolute inset-x-1 top-1 z-20 rounded border border-rose-300 bg-rose-100/95 px-1.5 py-1 text-center text-[10px] font-semibold text-rose-800 shadow-xs">
                            Feriado: {holiday.name}
                          </div>
                        ) : null}

                        {/* Exception Pill Overlay */}
                        {dayExceptions.length > 0 ? (
                          <div className="absolute inset-x-1 bottom-1 z-20 space-y-1">
                            {dayExceptions.slice(0, 2).map((ex) => {
                              const meta = EXCEPTION_LABELS[ex.exceptionType] ?? {
                                label: ex.exceptionType,
                                badge: 'warning' as const,
                              };
                              return (
                                <div
                                  key={ex.id}
                                  className="truncate rounded border border-amber-300 bg-amber-50/95 px-1.5 py-0.5 text-[10px] text-amber-900 shadow-xs"
                                  title={`${meta.label} · ${ex.doctor.shortCode}: ${ex.reason}`}
                                >
                                  <strong>{meta.label}:</strong> {ex.doctor.shortCode}
                                </div>
                              );
                            })}
                          </div>
                        ) : null}

                        {/* Scheduled Shift Blocks */}
                        {daySchedules.map((sched) => {
                          const startMin = timeToMinutes(sched.startTime);
                          const endMin = timeToMinutes(sched.endTime);
                          const calStartMin = CALENDAR_START_HOUR * 60;
                          const calEndMin = CALENDAR_END_HOUR * 60;
                          const clampedStart = Math.max(calStartMin, startMin);
                          const clampedEnd = Math.min(calEndMin, endMin);
                          if (clampedEnd <= clampedStart) return null;

                          const topPx = ((clampedStart - calStartMin) / 60) * HOUR_HEIGHT_PX;
                          const heightPx = Math.max(
                            28,
                            ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX,
                          );

                          const layout = layoutMap.get(sched.id) ?? { col: 0, totalCols: 1 };
                          const widthPct = 100 / layout.totalCols;
                          const leftPct = layout.col * widthPct;

                          const palette =
                            DOCTOR_PALETTES[doctorColorIndex.get(sched.doctorId) ?? 0] ??
                            DOCTOR_PALETTES[0]!;

                          // Optional break overlay inside the block
                          let breakTopPct: number | null = null;
                          let breakHeightPct: number | null = null;
                          if (sched.breakStartTime && sched.breakEndTime) {
                            const bStart = timeToMinutes(sched.breakStartTime);
                            const bEnd = timeToMinutes(sched.breakEndTime);
                            const totalDur = Math.max(1, endMin - startMin);
                            if (bStart >= startMin && bEnd <= endMin && bEnd > bStart) {
                              breakTopPct = ((bStart - startMin) / totalDur) * 100;
                              breakHeightPct = ((bEnd - bStart) / totalDur) * 100;
                            }
                          }

                          return (
                            <button
                              key={sched.id}
                              type="button"
                              onClick={() => openEditModal(sched)}
                              style={{
                                top: `${topPx}px`,
                                height: `${heightPx}px`,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                              }}
                              className={cn(
                                'absolute z-10 overflow-hidden rounded-md border border-l-4 p-1.5 text-left shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                palette.bg,
                                palette.border,
                              )}
                              title={`${sched.doctorShortCode} · ${sched.doctorFullName}\n${sched.specialtyName}\n${sched.startTime} - ${sched.endTime}${sched.consultingRoomCode ? ` · ${sched.consultingRoomCode}` : ''}`}
                            >
                              {breakTopPct !== null && breakHeightPct !== null ? (
                                <div
                                  style={{
                                    top: `${breakTopPct}%`,
                                    height: `${breakHeightPct}%`,
                                    backgroundImage:
                                      'repeating-linear-gradient(-45deg, rgba(100,116,139,0.16), rgba(100,116,139,0.16) 4px, rgba(255,255,255,0.65) 4px, rgba(255,255,255,0.65) 8px)',
                                  }}
                                  className="pointer-events-none absolute inset-x-0 flex items-center justify-center border-y border-dashed border-slate-400/70"
                                >
                                  <span className="rounded bg-white/85 px-1 text-[8.5px] font-semibold uppercase tracking-wider text-slate-600">
                                    Descanso
                                  </span>
                                </div>
                              ) : null}

                              <div className="relative z-10 flex h-full flex-col justify-between overflow-hidden">
                                <div>
                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      className={cn(
                                        'truncate text-[11px] font-bold leading-tight',
                                        palette.title,
                                      )}
                                    >
                                      {sched.doctorShortCode}
                                    </span>
                                    {sched.consultingRoomCode ? (
                                      <span className="shrink-0 rounded bg-white/80 px-1 text-[9px] font-semibold text-slate-700">
                                        {sched.consultingRoomCode}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="truncate text-[10px] font-medium text-slate-700">
                                    {sched.startTime}–{sched.endTime}
                                  </div>
                                  {heightPx >= 54 ? (
                                    <div className="truncate text-[10px] text-slate-600">
                                      {sched.specialtyName}
                                    </div>
                                  ) : null}
                                </div>
                                {heightPx >= 76 ? (
                                  <div className="flex items-center justify-between text-[9px] text-slate-500">
                                    <span>{sched.slotDurationMin}m/cita</span>
                                    {sched.breakStartTime && sched.breakEndTime ? (
                                      <span className="inline-flex items-center gap-0.5">
                                        <Coffee className="h-2.5 w-2.5" />
                                        {sched.breakStartTime}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {!loading && filteredSchedules.length === 0 ? (
              <div className="border-t bg-muted/20 p-6 text-center">
                <p className="text-sm font-medium text-foreground">
                  No hay horarios asignados para los filtros actuales.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Haga clic en cualquier celda del calendario o en &ldquo;Asignar Horario
                  Semanal&rdquo; para programar múltiples días a la vez.
                </p>
              </div>
            ) : null}
          </Card>
        </TabsContent>

        {/* TAB 2: COMPACT LIST */}
        <TabsContent value="list">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Listado de Horarios Regulares</CardTitle>
                <CardDescription>
                  Vista tabular completa con edición directa y desactivación.
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => openCreateModal()} className="gap-1.5">
                <Plus className="h-4 w-4" /> Nuevo bloque
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Día</TableHead>
                    <TableHead>Médico</TableHead>
                    <TableHead>Especialidad</TableHead>
                    <TableHead>Consultorio</TableHead>
                    <TableHead>Jornada / Descanso</TableHead>
                    <TableHead>Vigencia</TableHead>
                    <TableHead>Cita</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSchedules.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        {DAYS.find((d) => d.value === s.dayOfWeek)?.label ?? s.dayOfWeek}
                      </TableCell>
                      <TableCell>
                        {s.doctorShortCode} · {s.doctorFullName}
                      </TableCell>
                      <TableCell>{s.specialtyName}</TableCell>
                      <TableCell>{s.consultingRoomCode ?? '—'}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">
                          {s.startTime} - {s.endTime}
                        </div>
                        {s.breakStartTime && s.breakEndTime ? (
                          <div className="text-muted-foreground">
                            Descanso: {s.breakStartTime} - {s.breakEndTime}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {s.validFrom} {s.validTo ? `→ ${s.validTo}` : '→ Indefinido'}
                      </TableCell>
                      <TableCell>{s.slotDurationMin} min</TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(s)}
                            title="Editar horario"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeactivateSchedule(s.id)}
                            title="Desactivar horario"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredSchedules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                        Sin horarios activos registrados.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: CONSULTING ROOMS */}
        <TabsContent value="rooms">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Nuevo Consultorio</CardTitle>
                <CardDescription>
                  Cada consultorio evita doble asignación simultánea en PostgreSQL.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Código</Label>
                    <Input
                      placeholder="Ej. CONS-101"
                      value={roomForm.code}
                      onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Nombre</Label>
                    <Input
                      placeholder="Ej. Consultorio 101 - Medicina General"
                      value={roomForm.name}
                      onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Piso / Área (opcional)</Label>
                    <Input
                      placeholder="Ej. Piso 1"
                      value={roomForm.floor}
                      onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Agregar Consultorio
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Consultorios Registrados ({rooms.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {rooms.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                    >
                      <div>
                        <span className="font-semibold text-[#123D67]">{r.code}</span> · {r.name}
                        {r.floor ? (
                          <span className="ml-2 text-xs text-muted-foreground">({r.floor})</span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={r.isActive ? 'success' : 'warning'}>
                          {r.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleToggleRoomStatus(r)}
                        >
                          {r.isActive ? 'Desactivar' : 'Activar'}
                        </Button>
                      </div>
                    </li>
                  ))}
                  {rooms.length === 0 ? (
                    <li className="py-6 text-center text-xs text-muted-foreground">
                      No hay consultorios registrados aún.
                    </li>
                  ) : null}
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 4: EXCEPTIONS & HOLIDAYS */}
        <TabsContent value="exceptions">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Excepciones y Bloqueos ({exceptions.length})
                </CardTitle>
                <CardDescription>
                  Vacaciones, descansos médicos, bloqueos temporales o turnos extraordinarios.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={(e) => void handleCreateException(e)} className="grid gap-2 sm:grid-cols-2">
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
                  <div className="space-y-1">
                    <Label className="text-xs">Inicio</Label>
                    <Input
                      type="datetime-local"
                      value={excForm.startsAt}
                      onChange={(e) => setExcForm({ ...excForm, startsAt: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Fin</Label>
                    <Input
                      type="datetime-local"
                      value={excForm.endsAt}
                      onChange={(e) => setExcForm({ ...excForm, endsAt: e.target.value })}
                      required
                    />
                  </div>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Motivo (mínimo 3 caracteres)"
                    value={excForm.reason}
                    onChange={(e) => setExcForm({ ...excForm, reason: e.target.value })}
                    required
                  />
                  <Button size="sm" type="submit" className="sm:col-span-2">
                    Registrar Excepción
                  </Button>
                </form>

                <ul className="space-y-2 text-xs">
                  {exceptions.map((ex) => {
                    const meta = EXCEPTION_LABELS[ex.exceptionType] ?? {
                      label: ex.exceptionType,
                      badge: 'warning' as const,
                    };
                    return (
                      <li
                        key={ex.id}
                        className="flex items-start justify-between gap-2 rounded-lg border p-2.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={meta.badge}>{meta.label}</Badge>
                            <span className="font-semibold">
                              {ex.doctor.shortCode} · {ex.doctor.user.firstName}{' '}
                              {ex.doctor.user.lastName}
                            </span>
                          </div>
                          <div className="text-muted-foreground">
                            {ex.startsAt.slice(0, 16).replace('T', ' ')} →{' '}
                            {ex.endsAt.slice(0, 16).replace('T', ' ')}
                          </div>
                          <div>{ex.reason}</div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleDeactivateException(ex.id)}
                          title="Desactivar excepción"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      </li>
                    );
                  })}
                  {exceptions.length === 0 ? (
                    <li className="py-4 text-center text-muted-foreground">
                      Sin excepciones activas.
                    </li>
                  ) : null}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Feriados ({holidays.length})</CardTitle>
                <CardDescription>
                  Los feriados activos suspenden la generación regular de cupos en toda la clínica.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={(e) => void handleCreateHoliday(e)} className="grid gap-2 sm:grid-cols-2">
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
                  <Button size="sm" type="submit" className="sm:col-span-2">
                    Registrar Feriado
                  </Button>
                </form>

                <ul className="space-y-2 text-xs">
                  {holidays.map((h) => (
                    <li
                      key={h.id}
                      className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                    >
                      <span>
                        <strong className="text-[#123D67]">{h.holidayDate}</strong> · {h.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant={h.isActive ? 'default' : 'outline'}>
                          {h.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleToggleHoliday(h)}
                        >
                          {h.isActive ? 'Desactivar' : 'Activar'}
                        </Button>
                      </div>
                    </li>
                  ))}
                  {holidays.length === 0 ? (
                    <li className="py-4 text-center text-muted-foreground">
                      No hay feriados registrados.
                    </li>
                  ) : null}
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 5: AVAILABILITY PREVIEW */}
        <TabsContent value="availability">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Vista Previa de Disponibilidad Diaria (America/Lima)
              </CardTitle>
              <CardDescription>
                Simule los cupos efectivos considerando horarios, descansos, feriados, bloqueos y
                citas ya reservadas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => void handleCheckAvailability(e)}
                className="flex flex-wrap gap-2"
              >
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
                  <div className="space-y-2">
                    <div className="text-xs text-muted-foreground">
                      Total cupos generados: <strong>{availability.slots.length}</strong> ·
                      Disponibles:{' '}
                      <strong className="text-emerald-700">
                        {availability.slots.filter((s) => s.available).length}
                      </strong>
                    </div>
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
                  </div>
                )
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* MODAL: MULTI-DAY BATCH SCHEDULE ASSIGNMENT */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        size="lg"
        title="Asignar Horario Semanal"
        description="Seleccione uno o varios días de la semana y aplique una plantilla horaria en una sola operación atómica."
      >
        <form onSubmit={(e) => void handleCreateBatch(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Médico</Label>
              <Select
                value={batchForm.doctorId}
                onChange={(e) => {
                  const docId = e.target.value;
                  const doc = doctors.find((d) => d.id === docId);
                  const singleSpec =
                    doc && doc.specialties.length === 1
                      ? (doc.specialties[0]?.specialtyId ?? '')
                      : '';
                  setBatchForm({ ...batchForm, doctorId: docId, specialtyId: singleSpec });
                }}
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
                value={batchForm.specialtyId}
                onChange={(e) => setBatchForm({ ...batchForm, specialtyId: e.target.value })}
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
                value={batchForm.consultingRoomId}
                onChange={(e) => setBatchForm({ ...batchForm, consultingRoomId: e.target.value })}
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
          </div>

          {/* Interactive Multi-Day Selector */}
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-[#123D67]">
                Días de atención ({batchForm.daysOfWeek.length} seleccionados)
              </Label>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setBatchForm({ ...batchForm, daysOfWeek: [1, 2, 3, 4, 5] })}
                >
                  Lun–Vie
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setBatchForm({ ...batchForm, daysOfWeek: [1, 2, 3, 4, 5, 6] })}
                >
                  Lun–Sáb
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setBatchForm({ ...batchForm, daysOfWeek: [1, 2, 3, 4, 5, 6, 7] })}
                >
                  Todos
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setBatchForm({ ...batchForm, daysOfWeek: [] })}
                >
                  Limpiar
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {DAYS.map((d) => {
                const active = batchForm.daysOfWeek.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDayInBatch(d.value)}
                    className={cn(
                      'rounded-md border px-2 py-2 text-center text-xs font-semibold transition-all',
                      active
                        ? 'border-[#123D67] bg-[#123D67] text-white shadow-xs'
                        : 'border-border bg-white text-muted-foreground hover:border-[#239E9C] hover:text-foreground',
                    )}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Shift Presets */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-[#239E9C]" /> Plantillas rápidas de turno
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() =>
                    setBatchForm((prev) => ({
                      ...prev,
                      startTime: preset.startTime,
                      endTime: preset.endTime,
                      breakStartTime: preset.breakStartTime,
                      breakEndTime: preset.breakEndTime,
                    }))
                  }
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Hora inicio</Label>
              <Input
                type="time"
                value={batchForm.startTime}
                onChange={(e) => setBatchForm({ ...batchForm, startTime: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Hora fin</Label>
              <Input
                type="time"
                value={batchForm.endTime}
                onChange={(e) => setBatchForm({ ...batchForm, endTime: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Descanso inicio</Label>
              <Input
                type="time"
                value={batchForm.breakStartTime}
                onChange={(e) => setBatchForm({ ...batchForm, breakStartTime: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Descanso fin</Label>
              <Input
                type="time"
                value={batchForm.breakEndTime}
                onChange={(e) => setBatchForm({ ...batchForm, breakEndTime: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Duración de cita (min)</Label>
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={5}
                  max={240}
                  value={batchForm.slotDurationMin}
                  onChange={(e) => setBatchForm({ ...batchForm, slotDurationMin: e.target.value })}
                  required
                />
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {SLOT_DURATION_PRESETS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setBatchForm({ ...batchForm, slotDurationMin: String(min) })}
                    className={cn(
                      'rounded border px-1.5 py-0.5 text-[10px] font-medium',
                      batchForm.slotDurationMin === String(min)
                        ? 'border-[#239E9C] bg-[#239E9C] text-white'
                        : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {min}m
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label>Vigente desde</Label>
              <Input
                type="date"
                value={batchForm.validFrom}
                onChange={(e) => setBatchForm({ ...batchForm, validFrom: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1">
              <Label>Vigente hasta (opc.)</Label>
              <Input
                type="date"
                value={batchForm.validTo}
                onChange={(e) => setBatchForm({ ...batchForm, validTo: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? 'Guardando...'
                : `Guardar en ${batchForm.daysOfWeek.length} ${batchForm.daysOfWeek.length === 1 ? 'día' : 'días'}`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: EDIT / DEACTIVATE EXISTING SCHEDULE */}
      <Modal
        open={Boolean(editingSchedule)}
        onOpenChange={(open) => {
          if (!open) setEditingSchedule(null);
        }}
        size="md"
        title={
          editingSchedule
            ? `Editar Horario · ${editingSchedule.doctorShortCode}`
            : 'Editar Horario'
        }
        description={
          editingSchedule
            ? `${editingSchedule.doctorFullName} — ${editingSchedule.specialtyName}`
            : undefined
        }
      >
        {editingSchedule ? (
          <form onSubmit={(e) => void handleUpdateSchedule(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Día de la semana</Label>
                <Select
                  value={editForm.dayOfWeek}
                  onChange={(e) => setEditForm({ ...editForm, dayOfWeek: e.target.value })}
                >
                  {DAYS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Consultorio</Label>
                <Select
                  value={editForm.consultingRoomId}
                  onChange={(e) => setEditForm({ ...editForm, consultingRoomId: e.target.value })}
                >
                  <option value="">Sin consultorio fijo</option>
                  {rooms
                    .filter((r) => r.isActive || r.id === editingSchedule.consultingRoomId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} · {r.name}
                      </option>
                    ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Hora inicio</Label>
                <Input
                  type="time"
                  value={editForm.startTime}
                  onChange={(e) => setEditForm({ ...editForm, startTime: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Hora fin</Label>
                <Input
                  type="time"
                  value={editForm.endTime}
                  onChange={(e) => setEditForm({ ...editForm, endTime: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Descanso inicio (opc.)</Label>
                <Input
                  type="time"
                  value={editForm.breakStartTime}
                  onChange={(e) => setEditForm({ ...editForm, breakStartTime: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Descanso fin (opc.)</Label>
                <Input
                  type="time"
                  value={editForm.breakEndTime}
                  onChange={(e) => setEditForm({ ...editForm, breakEndTime: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Duración cita (min)</Label>
                <Input
                  type="number"
                  min={5}
                  max={240}
                  value={editForm.slotDurationMin}
                  onChange={(e) => setEditForm({ ...editForm, slotDurationMin: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Vigente desde</Label>
                <Input
                  type="date"
                  value={editForm.validFrom}
                  onChange={(e) => setEditForm({ ...editForm, validFrom: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Vigente hasta (opc.)</Label>
                <Input
                  type="date"
                  value={editForm.validTo}
                  onChange={(e) => setEditForm({ ...editForm, validTo: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                className="border-rose-200 text-rose-700 hover:bg-rose-50"
                onClick={() => void handleDeactivateSchedule(editingSchedule.id)}
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                Desactivar turno
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingSchedule(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Actualizando...' : 'Guardar Cambios'}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
