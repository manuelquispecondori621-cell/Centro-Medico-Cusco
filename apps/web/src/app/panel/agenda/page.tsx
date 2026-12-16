'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListChecks,
  Plus,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import {
  type AppointmentRecord,
  clinicalApi,
  type ConsultingRoomRecord,
  type DailyAppointmentsResponse,
  type DailyAvailabilityResponse,
  type DoctorRecord,
  type PatientRecord,
  type QueuePriorityType,
  type SpecialtyRecord,
  type WaitingQueueResponse,
  type WeeklyAppointmentsResponse,
} from '@/lib/clinical-api';
import { cn } from '@/lib/utils';
import {
  ALL_AGENDA_STATUSES,
  DAY_LABELS,
  formatShortDatePe,
  getMondayOfWeek,
  getTodayLimaDate,
  PRIORITY_META,
  shiftIsoDate,
  STATUS_META,
} from './agenda-status';
import { AgendaFullCalendar } from './components/AgendaFullCalendar';
import { AppointmentDetailPanel } from './components/AppointmentDetailPanel';
import { PatientQuickPicker } from './components/PatientQuickPicker';

type ViewMode = 'daily' | 'weekly' | 'availability' | 'queue';

function normalizeSearch(v: string): string {
  return v
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function ReceptionAgendaPage(): React.JSX.Element {
  const [viewMode, setViewMode] = React.useState<ViewMode>('daily');
  const [selectedDate, setSelectedDate] = React.useState<string>(() => getTodayLimaDate());
  const [filterSpecialtyId, setFilterSpecialtyId] = React.useState('');
  const [filterDoctorId, setFilterDoctorId] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState('');
  const [patientSearch, setPatientSearch] = React.useState('');

  const [specialties, setSpecialties] = React.useState<SpecialtyRecord[]>([]);
  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [rooms, setRooms] = React.useState<ConsultingRoomRecord[]>([]);

  const [dailyData, setDailyData] = React.useState<DailyAppointmentsResponse | null>(null);
  const [weeklyData, setWeeklyData] = React.useState<WeeklyAppointmentsResponse | null>(null);
  const [availabilityData, setAvailabilityData] = React.useState<DailyAvailabilityResponse | null>(
    null,
  );
  const [queueData, setQueueData] = React.useState<WaitingQueueResponse | null>(null);

  const [selectedAppointment, setSelectedAppointment] = React.useState<AppointmentRecord | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Booking form state
  const [showBookingForm, setShowBookingForm] = React.useState(true);
  const [bookingPatient, setBookingPatient] = React.useState<PatientRecord | null>(null);
  const [bookingSpecialtyId, setBookingSpecialtyId] = React.useState('');
  const [bookingDoctorId, setBookingDoctorId] = React.useState('');
  const [bookingDate, setBookingDate] = React.useState<string>(() => getTodayLimaDate());
  const [bookingRoomId, setBookingRoomId] = React.useState('');
  const [bookingType, setBookingType] = React.useState('FIRST_VISIT');
  const [bookingChannel, setBookingChannel] = React.useState('FRONT_DESK');
  const [bookingReason, setBookingReason] = React.useState('');
  const [bookingSlot, setBookingSlot] = React.useState<{
    startsAt: string;
    endsAt: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [bookingAvailability, setBookingAvailability] =
    React.useState<DailyAvailabilityResponse | null>(null);
  const [submittingBooking, setSubmittingBooking] = React.useState(false);

  // Load master catalogs once
  React.useEffect(() => {
    let active = true;
    void (async () => {
      const [specRes, docRes, roomRes] = await Promise.all([
        clinicalApi.listSpecialties(new URLSearchParams({ isActive: 'true' })),
        clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' })),
        clinicalApi.listConsultingRooms(),
      ]);
      if (!active) return;
      if (specRes.ok && specRes.data) setSpecialties(specRes.data);
      if (docRes.ok && docRes.data) setDoctors(docRes.data.items);
      if (roomRes.ok && roomRes.data) setRooms(roomRes.data);
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredDoctorsForFilter = React.useMemo(() => {
    if (!filterSpecialtyId) return doctors;
    return doctors.filter((d) => d.specialties.some((s) => s.specialtyId === filterSpecialtyId));
  }, [doctors, filterSpecialtyId]);

  const filteredDoctorsForBooking = React.useMemo(() => {
    if (!bookingSpecialtyId) return doctors;
    return doctors.filter((d) => d.specialties.some((s) => s.specialtyId === bookingSpecialtyId));
  }, [doctors, bookingSpecialtyId]);

  const loadAgendaData = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);

    const commonParams = new URLSearchParams();
    if (filterDoctorId) commonParams.set('doctorId', filterDoctorId);
    if (filterSpecialtyId) commonParams.set('specialtyId', filterSpecialtyId);
    if (filterStatus) commonParams.set('status', filterStatus);

    const dailyParams = new URLSearchParams(commonParams);
    dailyParams.set('date', selectedDate);

    const weeklyParams = new URLSearchParams(commonParams);
    weeklyParams.set('weekStart', getMondayOfWeek(selectedDate));

    const queueParams = new URLSearchParams({ date: selectedDate });
    if (filterDoctorId) queueParams.set('doctorId', filterDoctorId);
    if (filterSpecialtyId) queueParams.set('specialtyId', filterSpecialtyId);

    const [dailyRes, weeklyRes, queueRes, availRes] = await Promise.all([
      clinicalApi.getDailyAppointments(dailyParams),
      clinicalApi.getWeeklyAppointments(weeklyParams),
      clinicalApi.listWaitingQueue(queueParams),
      filterDoctorId
        ? clinicalApi.getAvailability(filterDoctorId, selectedDate, filterSpecialtyId || undefined)
        : Promise.resolve(null),
    ]);

    setLoading(false);

    if (dailyRes.ok && dailyRes.data) setDailyData(dailyRes.data);
    else if (!dailyRes.ok) setError(dailyRes.error ?? 'Error al cargar citas del día');

    if (weeklyRes.ok && weeklyRes.data) setWeeklyData(weeklyRes.data);
    if (queueRes.ok && queueRes.data) setQueueData(queueRes.data);
    if (availRes && availRes.ok && availRes.data) {
      setAvailabilityData(availRes.data);
    } else if (!filterDoctorId) {
      setAvailabilityData(null);
    }
  }, [selectedDate, filterDoctorId, filterSpecialtyId, filterStatus]);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const commonParams = new URLSearchParams();
      if (filterDoctorId) commonParams.set('doctorId', filterDoctorId);
      if (filterSpecialtyId) commonParams.set('specialtyId', filterSpecialtyId);
      if (filterStatus) commonParams.set('status', filterStatus);

      const dailyParams = new URLSearchParams(commonParams);
      dailyParams.set('date', selectedDate);

      const weeklyParams = new URLSearchParams(commonParams);
      weeklyParams.set('weekStart', getMondayOfWeek(selectedDate));

      const queueParams = new URLSearchParams({ date: selectedDate });
      if (filterDoctorId) queueParams.set('doctorId', filterDoctorId);
      if (filterSpecialtyId) queueParams.set('specialtyId', filterSpecialtyId);

      const [dailyRes, weeklyRes, queueRes, availRes] = await Promise.all([
        clinicalApi.getDailyAppointments(dailyParams),
        clinicalApi.getWeeklyAppointments(weeklyParams),
        clinicalApi.listWaitingQueue(queueParams),
        filterDoctorId
          ? clinicalApi.getAvailability(
              filterDoctorId,
              selectedDate,
              filterSpecialtyId || undefined,
            )
          : Promise.resolve(null),
      ]);

      if (!active) return;
      if (dailyRes.ok && dailyRes.data) setDailyData(dailyRes.data);
      else if (!dailyRes.ok) setError(dailyRes.error ?? 'Error al cargar citas del día');

      if (weeklyRes.ok && weeklyRes.data) setWeeklyData(weeklyRes.data);
      if (queueRes.ok && queueRes.data) setQueueData(queueRes.data);
      if (availRes && availRes.ok && availRes.data) {
        setAvailabilityData(availRes.data);
      } else if (!filterDoctorId) {
        setAvailabilityData(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedDate, filterDoctorId, filterSpecialtyId, filterStatus]);

  // Load real availability for the booking form whenever doctor + date + specialty change
  React.useEffect(() => {
    if (!bookingDoctorId || !bookingDate) {
      return;
    }
    let active = true;
    void clinicalApi
      .getAvailability(bookingDoctorId, bookingDate, bookingSpecialtyId || undefined)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data) {
          setBookingAvailability(res.data);
        } else {
          setBookingAvailability(null);
        }
      });
    return () => {
      active = false;
    };
  }, [bookingDoctorId, bookingDate, bookingSpecialtyId]);

  const visibleDailyAppointments = React.useMemo(() => {
    const items = dailyData?.items ?? [];
    const q = normalizeSearch(patientSearch);
    if (!q) return items;
    return items.filter(
      (a) =>
        normalizeSearch(a.patient.fullName).includes(q) ||
        normalizeSearch(a.patient.medicalRecordNumber).includes(q) ||
        normalizeSearch(a.appointmentCode).includes(q) ||
        (a.patient.primaryIdentifier
          ? normalizeSearch(a.patient.primaryIdentifier.identifierNumber).includes(q)
          : false),
    );
  }, [dailyData, patientSearch]);

  async function openAppointmentDetail(id: string): Promise<void> {
    const res = await clinicalApi.getAppointment(id);
    if (res.ok && res.data) {
      setSelectedAppointment(res.data);
    }
  }

  function prefillBookingFromSlot(params: {
    date: string;
    doctorId?: string;
    specialtyId?: string;
    consultingRoomId?: string | null;
    slot?: { startsAt: string; endsAt: string; startTime: string; endTime: string };
  }): void {
    setShowBookingForm(true);
    setBookingDate(params.date);
    if (params.specialtyId) setBookingSpecialtyId(params.specialtyId);
    if (params.doctorId) setBookingDoctorId(params.doctorId);
    if (params.consultingRoomId !== undefined) {
      setBookingRoomId(params.consultingRoomId ?? '');
    }
    setBookingSlot(params.slot ?? null);
    setError(null);
    setNotice(
      params.slot
        ? `Horario ${params.slot.startTime}-${params.slot.endTime} (${formatShortDatePe(params.date)}) seleccionado para nueva cita`
        : `Fecha ${formatShortDatePe(params.date)} seleccionada para nueva cita`,
    );
  }

  async function handleCreateAppointment(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!bookingPatient) {
      setError('Debe buscar o registrar un paciente antes de crear la cita');
      return;
    }
    if (!bookingSpecialtyId || !bookingDoctorId) {
      setError('Debe seleccionar una especialidad y un médico');
      return;
    }
    if (!bookingSlot) {
      setError('Debe seleccionar un horario disponible real del médico');
      return;
    }

    setSubmittingBooking(true);
    const res = await clinicalApi.createAppointment({
      patientId: bookingPatient.id,
      doctorId: bookingDoctorId,
      specialtyId: bookingSpecialtyId,
      ...(bookingRoomId ? { consultingRoomId: bookingRoomId } : {}),
      startsAt: bookingSlot.startsAt,
      endsAt: bookingSlot.endsAt,
      appointmentType: bookingType,
      bookingChannel: bookingChannel,
      ...(bookingReason.trim() ? { reason: bookingReason.trim() } : {}),
    });
    setSubmittingBooking(false);

    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo crear la cita');
      return;
    }

    setNotice(`Cita ${res.data.appointmentCode} creada en estado PROGRAMADA`);
    setBookingSlot(null);
    setBookingReason('');
    setSelectedAppointment(res.data);
    setSelectedDate(res.data.date);
    await loadAgendaData();

    // Refresh booking availability
    const availRes = await clinicalApi.getAvailability(
      bookingDoctorId,
      bookingDate,
      bookingSpecialtyId || undefined,
    );
    if (availRes.ok && availRes.data) setBookingAvailability(availRes.data);
  }

  async function handleQueueAction(
    queueEntryId: string,
    payload: {
      priority?: QueuePriorityType;
      action?: 'CALL' | 'START_CONSULTATION' | 'COMPLETE' | 'SKIP' | 'CANCEL';
    },
  ): Promise<void> {
    setError(null);
    const res = await clinicalApi.updateWaitingQueueEntry(queueEntryId, payload);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo actualizar la cola de espera');
      return;
    }
    setNotice(`Cola de espera actualizada (${res.data.appointmentCode} · ${res.data.status})`);
    if (selectedAppointment?.id === res.data.id) {
      setSelectedAppointment(res.data);
    }
    await loadAgendaData();
  }

  const summary = dailyData?.summary;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Recepción, Agenda Visual y Cola de Espera
          </h1>
          <p className="text-sm text-muted-foreground">
            Admisión de pacientes, disponibilidad real, control anti-doble reserva y flujo de sala
            de espera (hora local America/Lima).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadAgendaData()}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Actualizar
          </Button>
          <Button size="sm" onClick={() => setShowBookingForm((prev) => !prev)}>
            <Plus className="h-4 w-4" />
            {showBookingForm ? 'Ocultar nueva cita' : 'Nueva cita'}
          </Button>
        </div>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      {/* Leyenda y KPIs por estado */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {ALL_AGENDA_STATUSES.map((st) => {
          const meta = STATUS_META[st];
          const count = summary?.byStatus[st] ?? 0;
          const isFiltered = filterStatus === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus((prev) => (prev === st ? '' : st))}
              className={cn(
                'flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors',
                isFiltered ? 'border-primary ring-2 ring-primary/20' : 'border-border bg-card',
              )}
            >
              <div className="flex items-center gap-2">
                <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClass)} />
                <span className="text-xs font-medium text-foreground">{meta.label}</span>
              </div>
              <span className="text-base font-bold text-foreground">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Barra de filtros y selector de vista */}
      <Card>
        <CardContent className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Pestañas de vista */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vistas de agenda">
              <Button
                size="sm"
                variant={viewMode === 'daily' ? 'default' : 'outline'}
                onClick={() => setViewMode('daily')}
              >
                <CalendarDays className="h-4 w-4" />
                Calendario diario
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'weekly' ? 'default' : 'outline'}
                onClick={() => setViewMode('weekly')}
              >
                <CalendarRange className="h-4 w-4" />
                Calendario semanal
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'availability' ? 'default' : 'outline'}
                onClick={() => setViewMode('availability')}
              >
                <Clock className="h-4 w-4" />
                Disponibilidad real
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'queue' ? 'default' : 'outline'}
                onClick={() => setViewMode('queue')}
              >
                <ListChecks className="h-4 w-4" />
                Cola de espera ({queueData?.summary.waiting ?? 0})
              </Button>
            </div>

            {/* Navegación de fecha */}
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelectedDate((d) => shiftIsoDate(d, viewMode === 'weekly' ? -7 : -1))
                }
                aria-label="Anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Input
                type="date"
                className="w-40"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelectedDate((d) => shiftIsoDate(d, viewMode === 'weekly' ? 7 : 1))
                }
                aria-label="Siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSelectedDate(getTodayLimaDate())}
              >
                Hoy
              </Button>
            </div>
          </div>

          {/* Filtros por especialidad, médico, estado y paciente */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">Especialidad</Label>
              <Select
                value={filterSpecialtyId}
                onChange={(e) => {
                  setFilterSpecialtyId(e.target.value);
                  setFilterDoctorId('');
                }}
              >
                <option value="">Todas las especialidades</option>
                {specialties.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="text-xs">Médico</Label>
              <Select value={filterDoctorId} onChange={(e) => setFilterDoctorId(e.target.value)}>
                <option value="">Todos los médicos</option>
                {filteredDoctorsForFilter.map((d) => (
                  <option key={d.id} value={d.id}>
                    Dr(a). {d.fullName} ({d.shortCode})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="text-xs">Estado de cita</Label>
              <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="">Todos los estados</option>
                {ALL_AGENDA_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="text-xs">Buscar paciente o código</Label>
              <SearchInput
                placeholder="Nombre, DNI, HC o CIT-..."
                value={patientSearch}
                onChange={setPatientSearch}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cuerpo principal: Agenda Visual + Panel lateral (Nueva cita / Detalle) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div
          className={cn(
            showBookingForm || selectedAppointment ? 'xl:col-span-8' : 'xl:col-span-12',
          )}
        >
          {/* Calendario interactivo FullCalendar (Diario / Semanal) */}
          {viewMode === 'daily' || viewMode === 'weekly' ? (
            <div className="mb-4">
              <AgendaFullCalendar
                appointments={
                  viewMode === 'weekly'
                    ? (weeklyData?.days.flatMap((d) => d.appointments) ?? visibleDailyAppointments)
                    : visibleDailyAppointments
                }
                initialDate={selectedDate}
                initialView={viewMode === 'weekly' ? 'timeGridWeek' : 'timeGridDay'}
                onSelectAppointment={(appt) => void openAppointmentDetail(appt.id)}
                onSelectDateRange={(dateIso) => {
                  setBookingDate(dateIso);
                  setShowBookingForm(true);
                }}
              />
            </div>
          ) : null}

          {/* 1. CALENDARIO DIARIO */}
          {viewMode === 'daily' ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Agenda Diaria · {formatShortDatePe(selectedDate)}</CardTitle>
                    <CardDescription>
                      {dailyData?.isHoliday
                        ? `Feriado activo: ${dailyData.holidayName}`
                        : `${visibleDailyAppointments.length} cita(s) mostrada(s)`}
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      prefillBookingFromSlot({
                        date: selectedDate,
                        doctorId: filterDoctorId || undefined,
                        specialtyId: filterSpecialtyId || undefined,
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agendar este día
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Si hay médico filtrado, mostrar slots disponibles clicables para crear cita desde el calendario */}
                {availabilityData &&
                !availabilityData.isHoliday &&
                availabilityData.slots.length > 0 ? (
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="mb-2 text-xs font-semibold text-foreground">
                      Horarios del médico para {formatShortDatePe(selectedDate)} (clic en un turno
                      libre para reservar):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availabilityData.slots.map((slot) => (
                        <button
                          key={slot.startsAt}
                          type="button"
                          disabled={!slot.available}
                          onClick={() =>
                            prefillBookingFromSlot({
                              date: selectedDate,
                              doctorId: filterDoctorId,
                              specialtyId: slot.specialtyId,
                              consultingRoomId: slot.consultingRoomId,
                              slot: {
                                startsAt: slot.startsAt,
                                endsAt: slot.endsAt,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                              },
                            })
                          }
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                            slot.available
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                              : 'cursor-not-allowed border-border bg-muted text-muted-foreground line-through',
                          )}
                          title={
                            slot.available
                              ? `Disponible (${slot.specialtyName})`
                              : `No disponible: ${slot.blockedReason}`
                          }
                        >
                          {slot.startTime}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {visibleDailyAppointments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                    No hay citas registradas para los filtros seleccionados en esta fecha.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleDailyAppointments.map((appt) => {
                      const meta = STATUS_META[appt.status];
                      const isSelected = selectedAppointment?.id === appt.id;
                      return (
                        <div
                          key={appt.id}
                          onClick={() => void openAppointmentDetail(appt.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void openAppointmentDetail(appt.id);
                            }
                          }}
                          className={cn(
                            'flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 transition-colors',
                            meta.cardClass,
                            isSelected && 'ring-2 ring-primary',
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <div className="min-w-[78px] rounded bg-card px-2 py-1 text-center shadow-xs">
                              <p className="text-sm font-bold text-foreground">{appt.startTime}</p>
                              <p className="text-[10px] text-muted-foreground">{appt.endTime}</p>
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-foreground">
                                  {appt.patient.fullName}
                                </span>
                                <Badge variant="outline" className={meta.badgeClass}>
                                  {meta.label}
                                </Badge>
                                {appt.waitingQueue ? (
                                  <Badge variant="secondary" className="text-[11px]">
                                    Turno {appt.waitingQueue.ticketNumber}
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {appt.appointmentCode} · Dr(a). {appt.doctor.fullName} ·{' '}
                                {appt.specialty.name}
                                {appt.consultingRoom ? ` · ${appt.consultingRoom.code}` : ''}
                              </p>
                              {appt.reason ? (
                                <p className="text-xs text-foreground/80">{appt.reason}</p>
                              ) : null}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {appt.status === 'PROGRAMADA' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={async () => {
                                  const res = await clinicalApi.checkInAppointment(appt.id, {
                                    priority: 'NORMAL',
                                  });
                                  if (res.ok && res.data) {
                                    setNotice(
                                      `Llegada registrada (${res.data.waitingQueue?.ticketNumber ?? ''})`,
                                    );
                                    setSelectedAppointment(res.data);
                                    await loadAgendaData();
                                  } else {
                                    setError(res.error ?? 'Error al registrar llegada');
                                  }
                                }}
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Llegó
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void openAppointmentDetail(appt.id)}
                            >
                              Gestionar
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* 2. CALENDARIO SEMANAL */}
          {viewMode === 'weekly' ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>
                  Calendario Semanal{' '}
                  {weeklyData
                    ? `· ${formatShortDatePe(weeklyData.weekStart)} al ${formatShortDatePe(weeklyData.weekEnd)}`
                    : ''}
                </CardTitle>
                <CardDescription>
                  Total semana: {weeklyData?.summary.total ?? 0} cita(s). Haga clic en cualquier
                  cita para gestionarla o en &quot;+&quot; para agendar en ese día.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-7">
                  {(weeklyData?.days ?? []).map((day) => {
                    const q = normalizeSearch(patientSearch);
                    const dayAppts = q
                      ? day.appointments.filter(
                          (a) =>
                            normalizeSearch(a.patient.fullName).includes(q) ||
                            normalizeSearch(a.appointmentCode).includes(q),
                        )
                      : day.appointments;
                    const isSelectedDay = day.date === selectedDate;
                    return (
                      <div
                        key={day.date}
                        className={cn(
                          'flex min-h-[260px] flex-col rounded-lg border border-border bg-card p-2',
                          isSelectedDay && 'border-primary ring-1 ring-primary/40',
                          day.isHoliday && 'bg-rose-50/40',
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between border-b border-border pb-1.5">
                          <button
                            type="button"
                            className="text-left"
                            onClick={() => {
                              setSelectedDate(day.date);
                              setViewMode('daily');
                            }}
                          >
                            <p className="text-xs font-bold text-foreground">
                              {DAY_LABELS[day.dayOfWeek - 1]}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {day.date.slice(8, 10)}/{day.date.slice(5, 7)}
                            </p>
                          </button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0"
                            title={`Crear cita el ${formatShortDatePe(day.date)}`}
                            onClick={() =>
                              prefillBookingFromSlot({
                                date: day.date,
                                doctorId: filterDoctorId || undefined,
                                specialtyId: filterSpecialtyId || undefined,
                              })
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        {day.isHoliday ? (
                          <Badge variant="warning" className="mb-1.5 text-[10px]">
                            Feriado: {day.holidayName}
                          </Badge>
                        ) : null}

                        <div className="flex-1 space-y-1.5 overflow-y-auto">
                          {dayAppts.length === 0 ? (
                            <p className="py-4 text-center text-[11px] text-muted-foreground">
                              Sin citas
                            </p>
                          ) : (
                            dayAppts.map((appt) => {
                              const meta = STATUS_META[appt.status];
                              return (
                                <button
                                  key={appt.id}
                                  type="button"
                                  onClick={() => void openAppointmentDetail(appt.id)}
                                  className={cn(
                                    'w-full rounded border border-border p-1.5 text-left text-[11px] transition-colors',
                                    meta.cardClass,
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-1 font-semibold">
                                    <span>{appt.startTime}</span>
                                    <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
                                  </div>
                                  <p className="truncate font-medium text-foreground">
                                    {appt.patient.fullName}
                                  </p>
                                  <p className="truncate text-[10px] text-muted-foreground">
                                    {appt.doctor.shortCode} · {appt.specialty.code}
                                  </p>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* 3. VISTA DE DISPONIBILIDAD REAL */}
          {viewMode === 'availability' ? (
            <Card>
              <CardHeader>
                <CardTitle>Consulta de Disponibilidad Real</CardTitle>
                <CardDescription>
                  Seleccione un médico en el filtro superior y una fecha para inspeccionar horarios
                  libres, descansos, feriados, bloqueos y turnos ya reservados.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!filterDoctorId ? (
                  <Alert>
                    Seleccione un <strong>Médico</strong> en la barra de filtros superior para
                    calcular su disponibilidad efectiva del día {formatShortDatePe(selectedDate)}.
                  </Alert>
                ) : availabilityData?.isHoliday ? (
                  <Alert variant="error">
                    El {formatShortDatePe(selectedDate)} es feriado activo (
                    {availabilityData.holidayName}). No hay atención programada.
                  </Alert>
                ) : !availabilityData || availabilityData.slots.length === 0 ? (
                  <Alert>
                    El médico seleccionado no tiene horarios activos vigentes para el{' '}
                    {formatShortDatePe(selectedDate)}.
                  </Alert>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {availabilityData.slots.map((slot) => (
                      <button
                        key={slot.startsAt}
                        type="button"
                        disabled={!slot.available}
                        onClick={() =>
                          prefillBookingFromSlot({
                            date: selectedDate,
                            doctorId: filterDoctorId,
                            specialtyId: slot.specialtyId,
                            consultingRoomId: slot.consultingRoomId,
                            slot: {
                              startsAt: slot.startsAt,
                              endsAt: slot.endsAt,
                              startTime: slot.startTime,
                              endTime: slot.endTime,
                            },
                          })
                        }
                        className={cn(
                          'flex flex-col rounded-lg border p-2.5 text-left transition-colors',
                          slot.available
                            ? 'border-emerald-300 bg-emerald-50/80 hover:bg-emerald-100'
                            : 'cursor-not-allowed border-border bg-muted/60 opacity-75',
                        )}
                      >
                        <span className="text-sm font-bold text-foreground">
                          {slot.startTime} - {slot.endTime}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {slot.specialtyName}
                          {slot.consultingRoomCode ? ` · ${slot.consultingRoomCode}` : ''}
                        </span>
                        <span
                          className={cn(
                            'mt-1 text-[11px] font-semibold',
                            slot.available ? 'text-emerald-800' : 'text-rose-700',
                          )}
                        >
                          {slot.available
                            ? 'Disponible · Reservar'
                            : slot.blockedReason === 'BOOKED'
                              ? 'Ocupado'
                              : slot.blockedReason}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* 4. COLA DE ESPERA */}
          {viewMode === 'queue' ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Cola de Espera · {formatShortDatePe(selectedDate)}</CardTitle>
                    <CardDescription>
                      Ordenada automáticamente por prioridad (Urgente &gt; Preferencial &gt; Normal)
                      y hora de llegada.
                    </CardDescription>
                  </div>
                  <div className="flex gap-2 text-xs">
                    <Badge variant="outline">En sala: {queueData?.summary.waiting ?? 0}</Badge>
                    <Badge variant="outline">
                      En consulta: {queueData?.summary.inAttention ?? 0}
                    </Badge>
                    <Badge variant="outline">Atendidos: {queueData?.summary.completed ?? 0}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {!queueData || queueData.items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                    No hay pacientes en la cola de espera para esta fecha. Registre la llegada desde
                    una cita programada.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Turno</TableHead>
                        <TableHead>Paciente</TableHead>
                        <TableHead>Médico / Especialidad</TableHead>
                        <TableHead>Prioridad</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Espera</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {queueData.items.map((item) => {
                        const apptStatusMeta = STATUS_META[item.appointment.status];
                        const isActiveInQueue =
                          item.queueStatus === 'WAITING' || item.queueStatus === 'CALLED';
                        const isInAttention = item.queueStatus === 'IN_ATTENTION';
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="font-bold">{item.ticketNumber}</TableCell>
                            <TableCell>
                              <button
                                type="button"
                                className="text-left font-medium text-primary hover:underline"
                                onClick={() => void openAppointmentDetail(item.appointment.id)}
                              >
                                {item.appointment.patient.fullName}
                              </button>
                              <p className="text-[11px] text-muted-foreground">
                                Cita {item.appointment.startTime} ·{' '}
                                {item.appointment.appointmentCode}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs">
                              Dr(a). {item.appointment.doctor.fullName}
                              <p className="text-muted-foreground">
                                {item.appointment.specialty.name}
                                {item.consultingRoom ? ` · ${item.consultingRoom.code}` : ''}
                              </p>
                            </TableCell>
                            <TableCell>
                              {isActiveInQueue ? (
                                <Select
                                  value={item.priority}
                                  className="h-8 text-xs"
                                  onChange={(e) =>
                                    void handleQueueAction(item.id, {
                                      priority: e.target.value as QueuePriorityType,
                                    })
                                  }
                                >
                                  <option value="NORMAL">Normal</option>
                                  <option value="PREFERENTIAL">Preferencial</option>
                                  <option value="URGENT">Urgente</option>
                                </Select>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className={PRIORITY_META[item.priority].badgeClass}
                                >
                                  {PRIORITY_META[item.priority].label}
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={apptStatusMeta.badgeClass}>
                                {apptStatusMeta.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">{item.waitMinutes} min</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                {item.queueStatus === 'WAITING' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      void handleQueueAction(item.id, { action: 'CALL' })
                                    }
                                  >
                                    Llamar
                                  </Button>
                                ) : null}
                                {isActiveInQueue ? (
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      void handleQueueAction(item.id, {
                                        action: 'START_CONSULTATION',
                                      })
                                    }
                                  >
                                    A consulta
                                  </Button>
                                ) : null}
                                {isInAttention ? (
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      void handleQueueAction(item.id, { action: 'COMPLETE' })
                                    }
                                  >
                                    Atendida
                                  </Button>
                                ) : null}
                                {isActiveInQueue ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      void handleQueueAction(item.id, { action: 'SKIP' })
                                    }
                                  >
                                    No asistió
                                  </Button>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Panel lateral derecho: Detalle de cita seleccionada y/o Creación rápida de cita */}
        {showBookingForm || selectedAppointment ? (
          <div className="space-y-4 xl:col-span-4">
            {selectedAppointment ? (
              <AppointmentDetailPanel
                key={selectedAppointment.id}
                appointment={selectedAppointment}
                rooms={rooms}
                onClose={() => setSelectedAppointment(null)}
                onUpdated={(updated) => {
                  setSelectedAppointment(updated);
                  void loadAgendaData();
                }}
              />
            ) : null}

            {showBookingForm ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Nueva Cita Médica</CardTitle>
                  <CardDescription>
                    Flujo completo: paciente → especialidad → médico → horario real disponible.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleCreateAppointment(e)} className="space-y-3">
                    <PatientQuickPicker
                      selectedPatient={bookingPatient}
                      onSelect={setBookingPatient}
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs">Especialidad *</Label>
                        <Select
                          value={bookingSpecialtyId}
                          onChange={(e) => {
                            setBookingSpecialtyId(e.target.value);
                            setBookingDoctorId('');
                            setBookingSlot(null);
                          }}
                          required
                        >
                          <option value="">Seleccionar especialidad</option>
                          {specialties.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <Label className="text-xs">Médico *</Label>
                        <Select
                          value={bookingDoctorId}
                          onChange={(e) => {
                            setBookingDoctorId(e.target.value);
                            setBookingSlot(null);
                          }}
                          required
                        >
                          <option value="">Seleccionar médico</option>
                          {filteredDoctorsForBooking.map((d) => (
                            <option key={d.id} value={d.id}>
                              Dr(a). {d.fullName}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs">Fecha *</Label>
                        <Input
                          type="date"
                          value={bookingDate}
                          onChange={(e) => {
                            setBookingDate(e.target.value);
                            setBookingSlot(null);
                          }}
                          required
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Consultorio (opcional)</Label>
                        <Select
                          value={bookingRoomId}
                          onChange={(e) => setBookingRoomId(e.target.value)}
                        >
                          <option value="">Automático del horario</option>
                          {rooms
                            .filter((r) => r.isActive)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.code} - {r.name}
                              </option>
                            ))}
                        </Select>
                      </div>
                    </div>

                    {/* Selector de horario real disponible */}
                    <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-2.5">
                      <Label className="text-xs font-semibold">Disponibilidad real *</Label>
                      {!bookingDoctorId ? (
                        <p className="text-xs text-muted-foreground">
                          Seleccione un médico y una fecha para ver los horarios disponibles.
                        </p>
                      ) : bookingAvailability?.isHoliday ? (
                        <p className="text-xs font-medium text-rose-700">
                          Feriado activo: {bookingAvailability.holidayName}
                        </p>
                      ) : !bookingAvailability || bookingAvailability.slots.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Sin horarios vigentes para este médico en la fecha elegida.
                        </p>
                      ) : (
                        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pt-1">
                          {bookingAvailability.slots.map((s) => {
                            const selected = bookingSlot?.startsAt === s.startsAt;
                            return (
                              <button
                                key={s.startsAt}
                                type="button"
                                disabled={!s.available}
                                onClick={() => {
                                  setBookingSlot({
                                    startsAt: s.startsAt,
                                    endsAt: s.endsAt,
                                    startTime: s.startTime,
                                    endTime: s.endTime,
                                  });
                                  if (!bookingRoomId && s.consultingRoomId) {
                                    setBookingRoomId(s.consultingRoomId);
                                  }
                                }}
                                className={cn(
                                  'rounded border px-2 py-1 text-xs font-medium',
                                  selected
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : s.available
                                      ? 'border-emerald-300 bg-card text-foreground hover:bg-emerald-50'
                                      : 'cursor-not-allowed border-border bg-muted text-muted-foreground line-through',
                                )}
                              >
                                {s.startTime}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {bookingSlot ? (
                        <p className="text-xs font-medium text-primary">
                          Seleccionado: {bookingSlot.startTime} - {bookingSlot.endTime}
                        </p>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Tipo de cita</Label>
                        <Select
                          value={bookingType}
                          onChange={(e) => setBookingType(e.target.value)}
                        >
                          <option value="FIRST_VISIT">Primera vez</option>
                          <option value="FOLLOW_UP">Control / Seguimiento</option>
                          <option value="PROCEDURE">Procedimiento</option>
                          <option value="RESULTS_REVIEW">Lectura de resultados</option>
                          <option value="EMERGENCY_AMBULATORY">Urgencia ambulatoria</option>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs">Canal de reserva</Label>
                        <Select
                          value={bookingChannel}
                          onChange={(e) => setBookingChannel(e.target.value)}
                        >
                          <option value="FRONT_DESK">Recepción presencial</option>
                          <option value="PHONE">Teléfono</option>
                          <option value="INTERNAL_REFERRAL">Referencia interna</option>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <Label className="text-xs">Motivo / Observación</Label>
                      <Textarea
                        rows={2}
                        placeholder="Ej. Control cardiológico"
                        value={bookingReason}
                        onChange={(e) => setBookingReason(e.target.value)}
                      />
                    </div>

                    <Button type="submit" className="w-full" disabled={submittingBooking}>
                      {submittingBooking ? 'Reservando cita...' : 'Confirmar y crear cita'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
