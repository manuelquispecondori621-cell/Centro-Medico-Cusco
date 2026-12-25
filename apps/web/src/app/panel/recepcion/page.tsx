'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@/lib/zod-form-resolver';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CalendarPlus,
  MessageCircle,
  Printer,
  RefreshCw,
  UserCheck,
  UserPlus,
  Wallet,
  Zap,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
import { DocumentLookupButton } from '@/components/lookup/DocumentLookupButton';
import { Select } from '@/components/ui/select';
import {
  type AppointmentRecord,
  type PatientRecord,
  type WhatsappReminderInfo,
  clinicalApi,
} from '@/lib/clinical-api';
import { getTodayLimaDate, STATUS_META } from '../agenda/agenda-status';
import { PatientQuickPicker } from '../agenda/components/PatientQuickPicker';

const quickPatientSchema = z.object({
  identifierType: z.enum(['DNI', 'CE', 'PASAPORTE']),
  identifierNumber: z.string().trim().min(6, 'Documento inválido').max(20),
  firstName: z.string().trim().min(2, 'Ingrese nombres'),
  lastName: z.string().trim().min(2, 'Ingrese apellido paterno'),
  secondLastName: z.string().trim().optional(),
  birthDate: z.string().min(8, 'Seleccione fecha de nacimiento'),
  biologicalSex: z.enum(['FEMALE', 'MALE', 'INTERSEX', 'UNSPECIFIED']),
  phone: z.string().trim().optional(),
  whatsappPhone: z.string().trim().optional(),
  whatsappOptIn: z.boolean().optional(),
});

type QuickPatientValues = z.infer<typeof quickPatientSchema>;

export default function ReceptionPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [date, setDate] = React.useState(() => getTodayLimaDate());
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const [newPatientOpen, setNewPatientOpen] = React.useState(false);
  const [dniLookupMsg, setDniLookupMsg] = React.useState<{
    variant: 'info' | 'success' | 'warning';
    text: string;
  } | null>(null);
  const [bookingOpen, setBookingOpen] = React.useState(false);
  const [walkInOpen, setWalkInOpen] = React.useState(false);
  const [walkInMode, setWalkInMode] = React.useState<'new' | 'existing'>('new');
  const [walkInPatient, setWalkInPatient] = React.useState<PatientRecord | null>(null);
  const [walkInDni, setWalkInDni] = React.useState('');
  const [walkInFirstName, setWalkInFirstName] = React.useState('');
  const [walkInLastName, setWalkInLastName] = React.useState('');
  const [walkInSecondLastName, setWalkInSecondLastName] = React.useState('');
  const [walkInSex, setWalkInSex] = React.useState<'FEMALE' | 'MALE' | 'INTERSEX' | 'UNDETERMINED'>(
    'FEMALE',
  );
  const [walkInBirthDate, setWalkInBirthDate] = React.useState('');
  const [walkInPhone, setWalkInPhone] = React.useState('');
  const [walkInSpecialtyId, setWalkInSpecialtyId] = React.useState('');
  const [walkInDoctorId, setWalkInDoctorId] = React.useState('');
  const [walkInPriority, setWalkInPriority] = React.useState<'NORMAL' | 'PREFERENTIAL' | 'URGENT'>(
    'NORMAL',
  );
  const [submittingWalkIn, setSubmittingWalkIn] = React.useState(false);
  const [waModal, setWaModal] = React.useState<{
    appointment: AppointmentRecord;
    info: WhatsappReminderInfo;
  } | null>(null);

  // Quick booking state
  const [bookingPatient, setBookingPatient] = React.useState<PatientRecord | null>(null);
  const [bookingSpecialtyId, setBookingSpecialtyId] = React.useState('');
  const [bookingDoctorId, setBookingDoctorId] = React.useState('');
  const [bookingDate, setBookingDate] = React.useState(() => getTodayLimaDate());
  const [bookingSlot, setBookingSlot] = React.useState<{ startsAt: string; endsAt: string } | null>(
    null,
  );
  const [bookingReason, setBookingReason] = React.useState('');
  const [submittingBooking, setSubmittingBooking] = React.useState(false);

  const patientForm = useForm<QuickPatientValues>({
    resolver: zodResolver(quickPatientSchema),
    defaultValues: {
      identifierType: 'DNI',
      identifierNumber: '',
      firstName: '',
      lastName: '',
      secondLastName: '',
      birthDate: '',
      biologicalSex: 'FEMALE',
      phone: '',
      whatsappPhone: '',
      whatsappOptIn: false,
    },
  });

  const dailyQuery = useQuery({
    queryKey: ['reception', 'daily', date],
    queryFn: async () => {
      const res = await clinicalApi.getDailyAppointments(new URLSearchParams({ date }));
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error al cargar citas del día');
      return res.data;
    },
    refetchInterval:
      newPatientOpen || bookingOpen || walkInOpen || Boolean(waModal) ? false : 10_000,
  });

  const specialtiesQuery = useQuery({
    queryKey: ['catalog', 'specialties'],
    queryFn: async () => {
      const res = await clinicalApi.listSpecialties(new URLSearchParams({ isActive: 'true' }));
      return res.ok && res.data ? res.data : [];
    },
  });

  const doctorsQuery = useQuery({
    queryKey: ['catalog', 'doctors'],
    queryFn: async () => {
      const res = await clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' }));
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const availabilityQuery = useQuery({
    queryKey: ['reception', 'availability', bookingDoctorId, bookingDate],
    enabled: Boolean(bookingOpen && bookingDoctorId && bookingDate),
    queryFn: async () => {
      const res = await clinicalApi.getAvailability(
        bookingDoctorId,
        bookingDate,
        bookingSpecialtyId || undefined,
      );
      return res.ok && res.data ? res.data : null;
    },
  });

  const filteredDoctors = React.useMemo(() => {
    const all = doctorsQuery.data ?? [];
    if (!bookingSpecialtyId) return all;
    return all.filter((d) => d.specialties.some((s) => s.specialtyId === bookingSpecialtyId));
  }, [doctorsQuery.data, bookingSpecialtyId]);

  const walkInDoctors = React.useMemo(() => {
    const all = doctorsQuery.data ?? [];
    if (!walkInSpecialtyId) return all;
    return all.filter((d) => d.specialties.some((s) => s.specialtyId === walkInSpecialtyId));
  }, [doctorsQuery.data, walkInSpecialtyId]);

  // Preseleccionar Medicina General por defecto al abrir Atención Rápida
  React.useEffect(() => {
    if (!walkInOpen || walkInSpecialtyId || !specialtiesQuery.data?.length) return;
    const medGen = specialtiesQuery.data.find(
      (s) => s.code === 'MED-GEN' || s.name.toLowerCase().includes('medicina general'),
    );
    if (medGen) setWalkInSpecialtyId(medGen.id);
  }, [walkInOpen, walkInSpecialtyId, specialtiesQuery.data]);

  const handleOpenBlankRecordPdf = React.useCallback(async (appointmentId: string) => {
    setFeedback(null);
    const res = await clinicalApi.downloadBlankRecordPdf(appointmentId);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo generar el PDF de Historia Clínica en blanco.',
      });
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, []);

  const handleOpenBlankPrescriptionPdf = React.useCallback(async (appointmentId: string) => {
    setFeedback(null);
    const res = await clinicalApi.downloadBlankPrescriptionPdf(appointmentId);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo generar el PDF de Receta en blanco.',
      });
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, []);

  async function handleCreateWalkIn(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!walkInSpecialtyId) {
      setFeedback({ variant: 'error', text: 'Seleccione la especialidad solicitada.' });
      return;
    }
    if (walkInMode === 'existing' && !walkInPatient) {
      setFeedback({ variant: 'error', text: 'Seleccione un paciente existente.' });
      return;
    }
    if (
      walkInMode === 'new' &&
      (!walkInDni.trim() || !walkInFirstName.trim() || !walkInLastName.trim())
    ) {
      setFeedback({
        variant: 'error',
        text: 'Ingrese DNI, nombres y apellido paterno del paciente.',
      });
      return;
    }

    setSubmittingWalkIn(true);
    setFeedback(null);

    const payload: Record<string, unknown> = {
      specialtyId: walkInSpecialtyId,
      priority: walkInPriority,
      ...(walkInDoctorId ? { doctorId: walkInDoctorId } : {}),
      ...(walkInMode === 'existing' && walkInPatient
        ? { patientId: walkInPatient.id }
        : {
            newPatient: {
              identifierType: 'DNI',
              identifierNumber: walkInDni.trim(),
              firstName: walkInFirstName.trim(),
              lastName: walkInLastName.trim(),
              ...(walkInSecondLastName.trim()
                ? { secondLastName: walkInSecondLastName.trim() }
                : {}),
              biologicalSex: walkInSex,
              ...(walkInBirthDate ? { birthDate: walkInBirthDate } : {}),
              ...(walkInPhone.trim() ? { phone: walkInPhone.trim() } : {}),
            },
          }),
    };

    const res = await clinicalApi.createWalkInAttention(payload);
    setSubmittingWalkIn(false);

    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo registrar la atención rápida.',
      });
      return;
    }

    const created = res.data;
    setWalkInOpen(false);
    setWalkInPatient(null);
    setWalkInDni('');
    setWalkInFirstName('');
    setWalkInLastName('');
    setWalkInSecondLastName('');
    setWalkInBirthDate('');
    setWalkInPhone('');
    setWalkInDoctorId('');

    setFeedback({
      variant: 'success',
      text: `Atención ${created.appointmentCode} (${created.waitingQueue?.ticketNumber ?? 'En espera'}) creada para ${created.patient.fullName}. Abriendo Hoja de HC en blanco...`,
    });

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['reception', 'daily'] }),
      queryClient.invalidateQueries({ queryKey: ['waiting-queue'] }),
    ]);

    void handleOpenBlankRecordPdf(created.id);
  }

  const handleCheckIn = React.useCallback(
    async (appt: AppointmentRecord): Promise<void> => {
      setFeedback(null);
      const res = await clinicalApi.checkInAppointment(appt.id, { priority: 'NORMAL' });
      if (!res.ok) {
        setFeedback({ variant: 'error', text: res.error ?? 'No se pudo registrar la llegada.' });
        return;
      }
      setFeedback({
        variant: 'success',
        text: `Llegada registrada para ${appt.patient.fullName}. Paciente ingresado a cola de espera.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['reception', 'daily'] });
      await queryClient.invalidateQueries({ queryKey: ['waiting-queue'] });
    },
    [queryClient],
  );

  function handleWhatsapp(appt: AppointmentRecord): void {
    setFeedback(null);
    setWaModal({ appointment: appt, info: appt.whatsappReminder });
  }

  async function onCreatePatient(values: QuickPatientValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.createPatient({
      identifierType: values.identifierType,
      identifierNumber: values.identifierNumber,
      firstName: values.firstName,
      lastName: values.lastName,
      ...(values.secondLastName ? { secondLastName: values.secondLastName } : {}),
      birthDate: values.birthDate,
      biologicalSex: values.biologicalSex,
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.whatsappPhone ? { whatsappPhone: values.whatsappPhone } : {}),
      whatsappOptIn: Boolean(values.whatsappOptIn),
    });
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo registrar el paciente.' });
      return;
    }
    setNewPatientOpen(false);
    patientForm.reset();
    setBookingPatient(res.data);
    setFeedback({
      variant: 'success',
      text: `Paciente ${res.data.fullName} registrado (${res.data.medicalRecordNumber}).`,
    });
  }

  async function handleCreateBooking(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!bookingPatient || !bookingSpecialtyId || !bookingDoctorId || !bookingSlot) {
      setFeedback({
        variant: 'error',
        text: 'Seleccione paciente, especialidad, médico y un horario disponible.',
      });
      return;
    }
    setSubmittingBooking(true);
    setFeedback(null);
    const res = await clinicalApi.createAppointment({
      patientId: bookingPatient.id,
      specialtyId: bookingSpecialtyId,
      doctorId: bookingDoctorId,
      startsAt: bookingSlot.startsAt,
      endsAt: bookingSlot.endsAt,
      appointmentType: 'FIRST_VISIT',
      bookingChannel: 'FRONT_DESK',
      ...(bookingReason.trim() ? { reason: bookingReason.trim() } : {}),
    });
    setSubmittingBooking(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo reservar la cita.' });
      return;
    }
    setBookingOpen(false);
    setBookingSlot(null);
    setBookingReason('');
    setFeedback({ variant: 'success', text: 'Cita reservada correctamente en PostgreSQL.' });
    await queryClient.invalidateQueries({ queryKey: ['reception', 'daily'] });
  }

  const items = dailyQuery.data?.items ?? [];
  const scheduledCount = items.filter((i) => i.status === 'PROGRAMADA').length;
  const waitingCount = items.filter((i) => i.status === 'EN_ESPERA').length;
  const inConsultCount = items.filter((i) => i.status === 'EN_CONSULTA').length;
  const attendedCount = items.filter((i) => i.status === 'ATENDIDA').length;

  const columns = React.useMemo<ColumnDef<AppointmentRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'startTime',
        header: 'Hora',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold tabular-nums">
            {row.original.startTime} - {row.original.endTime}
          </span>
        ),
      },
      {
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => `${r.patient.fullName} ${r.patient.medicalRecordNumber}`,
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-foreground">{row.original.patient.fullName}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.patient.medicalRecordNumber}
            </p>
          </div>
        ),
      },
      {
        id: 'doctor',
        header: 'Médico / Especialidad',
        accessorFn: (r) => `${r.doctor.fullName} ${r.specialty.name}`,
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium">{row.original.doctor.fullName}</p>
            <p className="text-xs text-muted-foreground">{row.original.specialty.name}</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => {
          const meta = STATUS_META[row.original.status];
          return (
            <Badge
              variant={
                row.original.status === 'ATENDIDA'
                  ? 'success'
                  : row.original.status === 'EN_ESPERA'
                    ? 'warning'
                    : 'outline'
              }
            >
              {meta?.label ?? row.original.status}
            </Badge>
          );
        },
      },
      {
        id: 'actions',
        header: 'Admisión',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            {row.original.status === 'PROGRAMADA' ? (
              <Button size="sm" onClick={() => void handleCheckIn(row.original)}>
                <UserCheck className="h-3.5 w-3.5" />
                Llegada
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleOpenBlankRecordPdf(row.original.id)}
              title="Imprimir hoja de Historia Clínica en blanco (Logo + 4 datos)"
            >
              <Printer className="h-3.5 w-3.5" />
              HC en blanco
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleOpenBlankPrescriptionPdf(row.original.id)}
              title="Imprimir hoja de Receta Médica en blanco (para llenar a mano)"
            >
              <Printer className="h-3.5 w-3.5" />
              Receta a mano
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/panel/historia-clinica?patientId=${row.original.patient.id}`}>
                Historia
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleWhatsapp(row.original)}>
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/panel/caja?code=${encodeURIComponent(row.original.appointmentCode)}`}>
                <Wallet className="h-3.5 w-3.5" />
                Caja
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [handleCheckIn, handleOpenBlankRecordPdf, handleOpenBlankPrescriptionPdf],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admisión y Front-Desk"
        title="Recepción"
        description="Registro rápido de pacientes, admisión de llegadas, recordatorios manuales wa.me y enlace directo con caja."
        actions={
          <>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 w-40"
            />
            <Button variant="outline" size="sm" onClick={() => void dailyQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
            <Button variant="outline" size="sm" onClick={() => setNewPatientOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Nuevo Paciente
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBookingOpen(true)}>
              <CalendarPlus className="h-4 w-4" />
              Reservar Cita
            </Button>
            <Button
              size="sm"
              className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
              onClick={() => setWalkInOpen(true)}
            >
              <Zap className="h-4 w-4" />
              Atención Rápida / Imprimir HC en blanco
            </Button>
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {dailyQuery.error ? (
        <Alert variant="error">
          {dailyQuery.error instanceof Error ? dailyQuery.error.message : 'Error de conexión'}
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pendientes de llegada</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{scheduledCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">En sala de espera</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">{waitingCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">En consulta</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-primary">{inConsultCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Atendidos hoy</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{attendedCount}</p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={items}
        loading={dailyQuery.isLoading}
        searchPlaceholder="Buscar paciente, HC o médico..."
        emptyTitle="Sin citas programadas para esta fecha"
        emptyDescription="Use 'Reservar Cita' para agendar un nuevo paciente en un horario disponible."
      />

      {/* New Patient Modal (RHF + Zod) */}
      <Dialog open={newPatientOpen} onOpenChange={setNewPatientOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Nuevo Paciente</DialogTitle>
            <DialogDescription>
              Alta rápida en recepción con validación de documento de identidad.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={patientForm.handleSubmit(onCreatePatient)}
            className="space-y-3"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Tipo Documento</Label>
                <Select {...patientForm.register('identifierType')}>
                  <option value="DNI">DNI</option>
                  <option value="CE">Carné de Extranjería</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>N° Documento</Label>
                <div className="flex gap-1.5">
                  <Input
                    {...patientForm.register('identifierNumber')}
                    placeholder="8 dígitos (DNI)"
                  />
                  {patientForm.watch('identifierType') === 'DNI' ? (
                    <DocumentLookupButton
                      mode="DNI"
                      value={patientForm.watch('identifierNumber') ?? ''}
                      label="RENIEC"
                      onStatusMessage={setDniLookupMsg}
                      onResult={(res) => {
                        if (!res.found || !res.data) return;
                        const d = res.data;
                        if (d.nombres) patientForm.setValue('firstName', d.nombres);
                        if (d.apellidoPaterno) patientForm.setValue('lastName', d.apellidoPaterno);
                        if (d.apellidoMaterno) {
                          patientForm.setValue('secondLastName', d.apellidoMaterno);
                        }
                        if (d.fechaNacimiento) patientForm.setValue('birthDate', d.fechaNacimiento);
                        if (d.sexo) patientForm.setValue('biologicalSex', d.sexo);
                      }}
                    />
                  ) : null}
                </div>
                {dniLookupMsg ? (
                  <p
                    className={`text-xs ${
                      dniLookupMsg.variant === 'success' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {dniLookupMsg.text}
                  </p>
                ) : null}
                {patientForm.formState.errors.identifierNumber ? (
                  <p className="text-xs text-red-600">
                    {patientForm.formState.errors.identifierNumber.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Nombres</Label>
                <Input {...patientForm.register('firstName')} />
                {patientForm.formState.errors.firstName ? (
                  <p className="text-xs text-red-600">
                    {patientForm.formState.errors.firstName.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Apellido Paterno</Label>
                <Input {...patientForm.register('lastName')} />
                {patientForm.formState.errors.lastName ? (
                  <p className="text-xs text-red-600">
                    {patientForm.formState.errors.lastName.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Apellido Materno</Label>
                <Input {...patientForm.register('secondLastName')} />
              </div>
              <div className="space-y-1">
                <Label>Fecha de Nacimiento</Label>
                <Input type="date" {...patientForm.register('birthDate')} />
                {patientForm.formState.errors.birthDate ? (
                  <p className="text-xs text-red-600">
                    {patientForm.formState.errors.birthDate.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Sexo Biológico</Label>
                <Select {...patientForm.register('biologicalSex')}>
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                  <option value="INTERSEX">Intersexual</option>
                  <option value="UNSPECIFIED">No especificado</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Teléfono / WhatsApp</Label>
                <Input {...patientForm.register('whatsappPhone')} placeholder="999888777" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" {...patientForm.register('whatsappOptIn')} />
              Paciente autoriza recordatorios por enlace manual de WhatsApp (wa.me)
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewPatientOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={patientForm.formState.isSubmitting}>
                Guardar Paciente
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Fast Booking Modal */}
      <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reserva Rápida de Cita</DialogTitle>
            <DialogDescription>
              Consulta disponibilidad real en PostgreSQL y evita doble reserva mediante exclusión
              transaccional.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateBooking(e)} className="space-y-4">
            <PatientQuickPicker selectedPatient={bookingPatient} onSelect={setBookingPatient} />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Especialidad</Label>
                <Select
                  value={bookingSpecialtyId}
                  onChange={(e) => {
                    setBookingSpecialtyId(e.target.value);
                    setBookingDoctorId('');
                    setBookingSlot(null);
                  }}
                >
                  <option value="">Seleccionar...</option>
                  {(specialtiesQuery.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Médico</Label>
                <Select
                  value={bookingDoctorId}
                  onChange={(e) => {
                    setBookingDoctorId(e.target.value);
                    setBookingSlot(null);
                  }}
                >
                  <option value="">Seleccionar...</option>
                  {filteredDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fecha</Label>
                <Input
                  type="date"
                  value={bookingDate}
                  onChange={(e) => {
                    setBookingDate(e.target.value);
                    setBookingSlot(null);
                  }}
                />
              </div>
            </div>

            {availabilityQuery.data ? (
              <div className="space-y-2">
                <Label className="text-xs">Horarios disponibles reales</Label>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border p-2">
                  {availabilityQuery.data.slots.filter((s) => s.available).length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Sin horarios disponibles para esta fecha.
                    </p>
                  ) : (
                    availabilityQuery.data.slots
                      .filter((s) => s.available)
                      .map((slot) => (
                        <Button
                          key={slot.startsAt}
                          type="button"
                          size="sm"
                          variant={bookingSlot?.startsAt === slot.startsAt ? 'default' : 'outline'}
                          onClick={() =>
                            setBookingSlot({ startsAt: slot.startsAt, endsAt: slot.endsAt })
                          }
                        >
                          {slot.startTime}
                        </Button>
                      ))
                  )}
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              <Label className="text-xs">Motivo de consulta (opcional)</Label>
              <Input
                value={bookingReason}
                onChange={(e) => setBookingReason(e.target.value)}
                placeholder="Control, evaluación inicial..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBookingOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submittingBooking || !bookingSlot}>
                {submittingBooking ? 'Reservando...' : 'Confirmar Reserva'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Walk-In / Atención Rápida 1-clic Modal */}
      <Dialog open={walkInOpen} onOpenChange={setWalkInOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Atención Rápida / Imprimir HC en blanco</DialogTitle>
            <DialogDescription>
              Sin reserva previa: registra al paciente, genera número de atención y ticket de
              triaje, y abre la hoja de Historia Clínica en blanco lista para imprimir.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateWalkIn(e)} className="space-y-3">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={walkInMode === 'new' ? 'default' : 'outline'}
                onClick={() => setWalkInMode('new')}
              >
                Paciente Nuevo (por DNI)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={walkInMode === 'existing' ? 'default' : 'outline'}
                onClick={() => setWalkInMode('existing')}
              >
                Paciente Ya Registrado
              </Button>
            </div>

            {walkInMode === 'existing' ? (
              <PatientQuickPicker selectedPatient={walkInPatient} onSelect={setWalkInPatient} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">DNI *</Label>
                  <Input
                    value={walkInDni}
                    onChange={(e) => setWalkInDni(e.target.value)}
                    placeholder="8 dígitos"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Sexo *</Label>
                  <Select
                    value={walkInSex}
                    onChange={(e) =>
                      setWalkInSex(
                        e.target.value as 'FEMALE' | 'MALE' | 'INTERSEX' | 'UNDETERMINED',
                      )
                    }
                  >
                    <option value="FEMALE">Femenino</option>
                    <option value="MALE">Masculino</option>
                    <option value="INTERSEX">Intersexual</option>
                    <option value="UNDETERMINED">No determinado</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Nombres *</Label>
                  <Input
                    value={walkInFirstName}
                    onChange={(e) => setWalkInFirstName(e.target.value)}
                    placeholder="Ej. María Elena"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Apellido Paterno *</Label>
                  <Input
                    value={walkInLastName}
                    onChange={(e) => setWalkInLastName(e.target.value)}
                    placeholder="Ej. Quispe"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Apellido Materno (opcional)</Label>
                  <Input
                    value={walkInSecondLastName}
                    onChange={(e) => setWalkInSecondLastName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Teléfono / Celular (opcional)</Label>
                  <Input
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="984..."
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Fecha de nacimiento (opcional)</Label>
                  <Input
                    type="date"
                    value={walkInBirthDate}
                    onChange={(e) => setWalkInBirthDate(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Especialidad *</Label>
                <Select
                  value={walkInSpecialtyId}
                  onChange={(e) => {
                    setWalkInSpecialtyId(e.target.value);
                    setWalkInDoctorId('');
                  }}
                  required
                >
                  <option value="">Seleccione especialidad...</option>
                  {(specialtiesQuery.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Médico (automático si se omite)</Label>
                <Select
                  value={walkInDoctorId}
                  onChange={(e) => setWalkInDoctorId(e.target.value)}
                >
                  <option value="">Asignación automática (médico fijo / disponible)</option>
                  {walkInDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} {d.availabilityMode === 'ON_CALL' ? '(Por llamada)' : '(Fijo)'}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Prioridad de triaje / cola</Label>
              <Select
                value={walkInPriority}
                onChange={(e) =>
                  setWalkInPriority(e.target.value as 'NORMAL' | 'PREFERENTIAL' | 'URGENT')
                }
              >
                <option value="NORMAL">Normal</option>
                <option value="PREFERENTIAL">Preferencial (gestante / adulto mayor / niño)</option>
                <option value="URGENT">Urgente (Tópico / Emergencia)</option>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setWalkInOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submittingWalkIn}
                className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
              >
                <Printer className="h-4 w-4" />
                {submittingWalkIn ? 'Generando...' : 'Registrar e Imprimir HC en blanco'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Manual Link Modal */}
      <Dialog open={Boolean(waModal)} onOpenChange={(o) => !o && setWaModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Recordatorio por WhatsApp (wa.me)</DialogTitle>
            <DialogDescription>{waModal?.info.disclaimer}</DialogDescription>
          </DialogHeader>
          {waModal ? (
            waModal.info.eligible && waModal.info.waMeUrl ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap">
                  {waModal.info.messagePreview}
                </div>
                <Button asChild className="w-full">
                  <a href={waModal.info.waMeUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4" />
                    Abrir enlace wa.me en nueva pestaña
                  </a>
                </Button>
              </div>
            ) : (
              <Alert variant="info">
                {waModal.info.reason ?? 'El paciente no tiene WhatsApp habilitado.'}
              </Alert>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
