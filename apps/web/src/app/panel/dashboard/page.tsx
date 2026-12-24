'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CalendarDays,
  Clock3,
  Database,
  FlaskConical,
  RefreshCw,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandSymbol } from '@/components/brand';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { SecondaryButton } from '@/components/ui/secondary-button';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { fetchApiReadiness } from '@/lib/api-client';
import {
  type AgendaAppointmentStatus,
  type AppointmentRecord,
  clinicalApi,
} from '@/lib/clinical-api';
import { getTodayLimaDate, shiftIsoDate, STATUS_META } from '../agenda/agenda-status';

const STATUS_TO_TONE: Record<AgendaAppointmentStatus, StatusTone> = {
  PROGRAMADA: 'info',
  EN_ESPERA: 'warning',
  EN_CONSULTA: 'teal',
  ATENDIDA: 'success',
  CANCELADA: 'danger',
  NO_ASISTIO: 'neutral',
};

export default function DashboardPage(): React.JSX.Element {
  const router = useRouter();
  const today = getTodayLimaDate();
  const fourteenDaysAgo = shiftIsoDate(today, -13);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });

  const configQuery = useQuery({
    queryKey: ['system-config'],
    queryFn: async () => {
      const res = await clinicalApi.getSystemConfig();
      return res.ok && res.data ? res.data : null;
    },
    staleTime: 5 * 60_000,
  });

  const user = meQuery.data;
  const perms = user?.permissions ?? [];
  const canManageAppointments = perms.includes('appointments.manage');
  const canReadAppointments = perms.includes('appointments.read') || canManageAppointments;
  const canManageQueue = perms.includes('queue.manage');
  const canConsultations =
    perms.includes('consultations.read') || perms.includes('consultations.write');
  const canManageDoctors = perms.includes('doctors.manage');
  const canReadDoctors = perms.includes('doctors.read') || canManageDoctors;
  const canCash =
    perms.includes('payments.manage') ||
    perms.includes('cash.open_close') ||
    perms.includes('settlements.manage');
  const canAncillaryModule =
    perms.includes('ancillary_orders.manage') ||
    perms.includes('ancillary_results.write') ||
    perms.includes('ancillary_results.validate');
  const canAncillary =
    perms.includes('ancillary_orders.read') ||
    perms.includes('ancillary_results.read') ||
    canAncillaryModule;
  const isAuxiliaryOnly =
    Boolean(user) && !canManageAppointments && !canConsultations && !canCash && canAncillaryModule;
  const isPharmacyOnly =
    Boolean(user) &&
    !canManageAppointments &&
    !canConsultations &&
    !canCash &&
    !canAncillaryModule &&
    perms.includes('pharmacy.dispense');

  React.useEffect(() => {
    if (isPharmacyOnly) {
      router.replace('/panel/farmacia');
    }
  }, [isPharmacyOnly, router]);

  const readinessQuery = useQuery({
    queryKey: ['health', 'ready'],
    queryFn: async () => {
      const res = await fetchApiReadiness();
      return res.data ?? null;
    },
  });

  const dailyApptsQuery = useQuery({
    queryKey: ['dashboard', 'appointments', today],
    enabled: Boolean(user && canReadAppointments),
    queryFn: async () => {
      const res = await clinicalApi.getDailyAppointments(new URLSearchParams({ date: today }));
      return res.ok && res.data ? res.data : null;
    },
    refetchInterval: 15_000,
  });

  const queueQuery = useQuery({
    queryKey: ['dashboard', 'queue', today],
    enabled: Boolean(user && (canReadAppointments || canManageQueue)),
    queryFn: async () => {
      const res = await clinicalApi.listWaitingQueue(new URLSearchParams({ date: today }));
      return res.ok && res.data ? res.data : null;
    },
    refetchInterval: 15_000,
  });

  const doctorsQuery = useQuery({
    queryKey: ['dashboard', 'doctors'],
    enabled: Boolean(user && canReadDoctors),
    queryFn: async () => {
      const res = await clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' }));
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const ancillaryQuery = useQuery({
    queryKey: ['dashboard', 'ancillary'],
    enabled: Boolean(user && canAncillary),
    queryFn: async () => {
      const res = await clinicalApi.listAncillaryOrders();
      return res.ok && res.data ? res.data : null;
    },
    refetchInterval: 15_000,
  });

  const pendingLabOrders = React.useMemo(
    () =>
      (ancillaryQuery.data?.items ?? []).filter(
        (o) => o.trayStatus === 'PENDIENTE' || o.trayStatus === 'EN_PROCESO',
      ),
    [ancillaryQuery.data],
  );

  // Mapa rápido por patientId para distinguir si un paciente "EN_CONSULTA" está en Laboratorio o con resultados listos
  const patientLabState = React.useMemo(() => {
    const map = new Map<string, 'PENDING' | 'READY'>();
    for (const o of ancillaryQuery.data?.items ?? []) {
      if (o.trayStatus === 'PENDIENTE' || o.trayStatus === 'EN_PROCESO') {
        map.set(o.patient.id, 'PENDING');
      } else if (o.trayStatus === 'COMPLETADA' && !map.has(o.patient.id)) {
        map.set(o.patient.id, 'READY');
      }
    }
    return map;
  }, [ancillaryQuery.data]);

  const incomeQuery = useQuery({
    queryKey: ['dashboard', 'income-14d', fourteenDaysAgo, today],
    enabled: Boolean(user && canCash),
    queryFn: async () => {
      const res = await clinicalApi.reportDailyIncome(
        new URLSearchParams({ dateFrom: fourteenDaysAgo, dateTo: today }),
      );
      return res.ok && res.data ? res.data : null;
    },
  });

  const registersQuery = useQuery({
    queryKey: ['dashboard', 'registers'],
    enabled: Boolean(user && canCash),
    queryFn: async () => {
      const res = await clinicalApi.listCashRegisters();
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const appointmentStatusData = React.useMemo(() => {
    const items = dailyApptsQuery.data?.items ?? [];
    const counts: Record<string, number> = {
      PROGRAMADA: 0,
      EN_ESPERA: 0,
      EN_CONSULTA: 0,
      ATENDIDA: 0,
      CANCELADA: 0,
      NO_ASISTIO: 0,
    };
    for (const appt of items) {
      counts[appt.status] = (counts[appt.status] ?? 0) + 1;
    }
    return Object.entries(counts).map(([status, total]) => ({
      name: STATUS_META[status as keyof typeof STATUS_META]?.label ?? status,
      total,
    }));
  }, [dailyApptsQuery.data]);

  const incomeChartData = React.useMemo(() => {
    const items = incomeQuery.data?.items ?? [];
    return items.map((item) => ({
      date: item.date.slice(5),
      neto: Number(item.netIncomePen),
      efectivo: Number(item.cashNetPen),
      noEfectivo: Number(item.nonCashNetPen),
    }));
  }, [incomeQuery.data]);

  const attendedTodayCount = React.useMemo(
    () => (dailyApptsQuery.data?.items ?? []).filter((a) => a.status === 'ATENDIDA').length,
    [dailyApptsQuery.data],
  );
  const openRegister = registersQuery.data?.find((r) => r.activeClosure) ?? null;
  const clinicName = configQuery.data?.clinicName || 'Centro Médico Cusco';

  const appointmentColumns = React.useMemo<ColumnDef<AppointmentRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'startTime',
        header: 'Hora',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[#123D67] tabular-nums">
            {row.original.startTime}
          </span>
        ),
      },
      {
        id: 'patient',
        header: 'Paciente',
        accessorFn: (r) => r.patient.fullName,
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
            <p className="text-sm">{row.original.doctor.fullName}</p>
            <p className="text-xs text-muted-foreground">{row.original.specialty.name}</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => {
          const st = row.original.status;
          const labState = patientLabState.get(row.original.patient.id);
          if (st === 'EN_CONSULTA' && labState === 'PENDING') {
            return <StatusBadge label="En Laboratorio (esperando pruebas)" tone="warning" />;
          }
          if (st === 'EN_CONSULTA' && labState === 'READY') {
            return <StatusBadge label="Resultados Lab listos (volver a médico)" tone="success" />;
          }
          const meta = STATUS_META[st];
          return (
            <StatusBadge
              label={meta?.label ?? st}
              tone={STATUS_TO_TONE[st]}
            />
          );
        },
      },
    ],
    [patientLabState],
  );

  function handleRefreshAll(): void {
    void dailyApptsQuery.refetch();
    void queueQuery.refetch();
    void doctorsQuery.refetch();
    void ancillaryQuery.refetch();
    void incomeQuery.refetch();
    void registersQuery.refetch();
    void readinessQuery.refetch();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${clinicName} · Centro de Control Clínico`}
        title={`Bienvenido, ${user?.firstName ?? ''}`}
        description="Resumen operativo, clínico y financiero consultado en vivo desde PostgreSQL."
        badges={
          readinessQuery.data ? (
            <Badge variant={readinessQuery.data.status === 'ready' ? 'success' : 'warning'}>
              <Database className="mr-1 h-3 w-3" />
              PostgreSQL{' '}
              {readinessQuery.data.dependencies.database.status === 'up' ? 'Activo' : 'Alerta'}
            </Badge>
          ) : null
        }
        actions={
          <SecondaryButton type="button" size="sm" onClick={handleRefreshAll}>
            <RefreshCw className="h-4 w-4" />
            Actualizar datos
          </SecondaryButton>
        }
      />

      {/* Institutional Banner Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#1B466E]/20 bg-gradient-to-r from-[#0C2947] via-[#123D67] to-[#245B85] p-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <BrandSymbol size={44} theme="dark" />
          <div>
            <p className="font-brand text-xs font-semibold uppercase tracking-[0.22em] text-[#66C6C2]">
              {clinicName}
            </p>
            <p className="mt-0.5 text-sm font-medium text-white/95">
              {configQuery.data?.clinicTaglineVariant === 'health'
                ? 'HEALTH · Operación Clínica Integral'
                : `${configQuery.data?.clinicSubtitle || 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.'} · ${configQuery.data?.clinicEstablishedLabel || 'DESDE 2026'}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAuxiliaryOnly ? (
            <>
              <Link
                href="/panel/triaje"
                className="rounded-lg bg-[#239E9C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E8A88]"
              >
                Ir a Triaje
              </Link>
              <Link
                href="/panel/laboratorio"
                className="rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              >
                Bandeja de Laboratorio
              </Link>
            </>
          ) : canManageAppointments ? (
            <Link
              href="/panel/recepcion"
              className="rounded-lg bg-[#239E9C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E8A88]"
            >
              Admisión y Recepción
            </Link>
          ) : canConsultations ? (
            <Link
              href="/panel/medico"
              className="rounded-lg bg-[#239E9C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E8A88]"
            >
              Consultorio Médico
            </Link>
          ) : canManageQueue ? (
            <Link
              href="/panel/cola-espera"
              className="rounded-lg bg-[#239E9C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E8A88]"
            >
              Cola de Espera
            </Link>
          ) : null}
          {canManageDoctors ? (
            <Link
              href="/panel/medicos"
              className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              Staff: {doctorsQuery.data?.length ?? 0} médico(s)
            </Link>
          ) : canReadDoctors ? (
            <span className="rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white/90">
              Staff activo: {doctorsQuery.data?.length ?? 0} médico(s)
            </span>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isAuxiliaryOnly ? (
          <>
            <StatCard
              label="Pendientes de Triaje"
              value={queueQuery.data?.summary.waiting ?? 0}
              icon={Clock3}
              tone="gold"
              description="Pacientes esperando toma de signos vitales"
              href="/panel/triaje"
              hrefLabel="Abrir Triaje"
              loading={queueQuery.isLoading}
            />
            <StatCard
              label="Órdenes de Laboratorio"
              value={pendingLabOrders.length}
              icon={FlaskConical}
              tone="teal"
              description="Pendientes de toma o carga de resultado"
              href="/panel/laboratorio"
              hrefLabel="Abrir Laboratorio"
              loading={ancillaryQuery.isLoading}
            />
          </>
        ) : (
          <>
            {canReadAppointments ? (
              <StatCard
                label="Citas de Hoy"
                value={dailyApptsQuery.data?.items.length ?? 0}
                icon={CalendarDays}
                tone="navy"
                description={`${attendedTodayCount} paciente(s) atendido(s)`}
                href={
                  canManageAppointments
                    ? '/panel/agenda'
                    : canConsultations
                      ? '/panel/medico'
                      : undefined
                }
                hrefLabel={
                  canManageAppointments
                    ? 'Abrir agenda'
                    : canConsultations
                      ? 'Ir a consultorio'
                      : undefined
                }
                loading={dailyApptsQuery.isLoading}
              />
            ) : null}

            {canReadAppointments || canManageQueue ? (
              <StatCard
                label="En Cola de Espera"
                value={queueQuery.data?.summary.waiting ?? 0}
                icon={Clock3}
                tone="gold"
                description="Pacientes con llegada registrada"
                href={
                  canManageQueue
                    ? '/panel/cola-espera'
                    : canConsultations
                      ? '/panel/medico'
                      : undefined
                }
                hrefLabel={
                  canManageQueue
                    ? 'Gestionar cola'
                    : canConsultations
                      ? 'Ver en consultorio'
                      : undefined
                }
                loading={queueQuery.isLoading}
              />
            ) : null}

            {canAncillary ? (
              <StatCard
                label="Auxiliares Pendientes"
                value={
                  (ancillaryQuery.data?.summary.pendingCount ?? 0) +
                  (ancillaryQuery.data?.summary.inProcessCount ?? 0)
                }
                icon={FlaskConical}
                tone="teal"
                description="Laboratorio e imágenes en curso"
                href={canAncillaryModule ? '/panel/laboratorio' : undefined}
                hrefLabel={canAncillaryModule ? 'Ver órdenes' : undefined}
                loading={ancillaryQuery.isLoading}
              />
            ) : canReadDoctors ? (
              <StatCard
                label="Médicos Activos"
                value={doctorsQuery.data?.length ?? 0}
                icon={Stethoscope}
                tone="teal"
                description="Staff médico habilitado"
                href={canManageDoctors ? '/panel/medicos' : undefined}
                hrefLabel={canManageDoctors ? 'Ver staff' : undefined}
                loading={doctorsQuery.isLoading}
              />
            ) : null}

            {canCash ? (
              <StatCard
                label="Ingresos Netos (14 días)"
                value={`S/ ${incomeQuery.data?.summary.netIncomePen ?? '0.00'}`}
                icon={Wallet}
                tone="emerald"
                description={openRegister ? `Caja ${openRegister.code} abierta` : 'Sin caja abierta'}
                href="/panel/caja"
                hrefLabel="Ir a Caja"
                loading={incomeQuery.isLoading}
              />
            ) : null}
          </>
        )}
      </div>

      {/* Órdenes de Laboratorio Pendientes (visible de inmediato en el Dashboard) */}
      {canAncillary && pendingLabOrders.length > 0 ? (
        <Card className="border-amber-300 bg-amber-50/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-amber-950">
                <FlaskConical className="h-4 w-4 text-amber-700" />
                Pendientes en Laboratorio / Imágenes ({pendingLabOrders.length})
              </CardTitle>
              <CardDescription>
                Pacientes enviados por el médico para toma de muestras o exámenes auxiliares
              </CardDescription>
            </div>
            {canAncillaryModule ? (
              <SecondaryButton size="sm" asChild>
                <Link href="/panel/laboratorio">Ir a Laboratorio →</Link>
              </SecondaryButton>
            ) : null}
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {pendingLabOrders.slice(0, 6).map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-foreground">{ord.patient.fullName}</span>
                      <Badge variant={ord.trayStatus === 'EN_PROCESO' ? 'default' : 'warning'}>
                        {ord.trayStatus === 'EN_PROCESO' ? 'En proceso' : 'Pendiente'}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                      {ord.requestedStudyName}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {ord.orderNumber}
                      {ord.orderedByDoctor ? ` · Dr(a). ${ord.orderedByDoctor.fullName}` : ''}
                    </p>
                  </div>
                  {canAncillaryModule ? (
                    <Link
                      href={`/panel/laboratorio/${ord.id}`}
                      className="inline-flex items-center justify-center rounded-md bg-[#138092] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0f6b7a]"
                    >
                      Atender y subir resultado →
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Recharts Visualizations — Corporate Palette (oculto para Auxiliar/Lab para evitar ruido) */}
      {!isAuxiliaryOnly ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {canReadAppointments ? (
            <Card>
              <CardHeader>
                <CardTitle>Distribución de Citas de Hoy</CardTitle>
                <CardDescription>Conteo real por estado clínico ({today})</CardDescription>
              </CardHeader>
              <CardContent className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={appointmentStatusData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E9ED" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#647583' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#647583' }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Citas" fill="#123D67" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          ) : null}

          {canCash ? (
            <Card>
              <CardHeader>
                <CardTitle>Evolución de Ingresos Netos (PEN)</CardTitle>
                <CardDescription>Últimos 14 días registrados en PostgreSQL</CardDescription>
              </CardHeader>
              <CardContent className="h-64 w-full">
                {incomeChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    Aún no hay cobros registrados en los últimos 14 días.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={incomeChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E9ED" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#647583' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#647583' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="neto"
                        name="Neto (S/)"
                        stroke="#239E9C"
                        fill="#EAF6F6"
                        strokeWidth={2.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* Today's Schedule Snapshot */}
      {canReadAppointments ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Agenda del Día ({today})</CardTitle>
              <CardDescription>Citas programadas y en curso</CardDescription>
            </div>
            {canManageAppointments ? (
              <SecondaryButton size="sm" asChild>
                <Link href="/panel/recepcion">Ir a Recepción</Link>
              </SecondaryButton>
            ) : canConsultations ? (
              <SecondaryButton size="sm" asChild>
                <Link href="/panel/medico">Ir a Consultorio</Link>
              </SecondaryButton>
            ) : canManageQueue ? (
              <SecondaryButton size="sm" asChild>
                <Link href="/panel/cola-espera">Ir a Cola de Espera</Link>
              </SecondaryButton>
            ) : null}
          </CardHeader>
          <CardContent>
            <DataTable
              columns={appointmentColumns}
              data={dailyApptsQuery.data?.items ?? []}
              loading={dailyApptsQuery.isLoading}
              searchPlaceholder="Buscar paciente o médico..."
              defaultPageSize={10}
              emptyTitle="Sin citas registradas para hoy"
              emptyDescription={
                canManageAppointments
                  ? 'Puede programar una nueva cita desde Recepción o Agenda.'
                  : 'No se registran citas programadas para el día de hoy.'
              }
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
