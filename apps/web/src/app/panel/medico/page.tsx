'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  RefreshCw,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  clinicalApi,
  type ConsultationDetailRecord,
  type DoctorWorkbenchResponse,
  type PatientClinicalHistoryResponse,
  type WorkbenchAppointmentItem,
} from '@/lib/clinical-api';
import { cn } from '@/lib/utils';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { getTodayLimaDate, PRIORITY_META, STATUS_META } from '../agenda/agenda-status';
import { CatalogImportModal } from './components/CatalogImportModal';
import { ConsultationWorkspace } from './components/ConsultationWorkspace';
import { PatientClinicalSidebar } from './components/PatientClinicalSidebar';

type WorkbenchTab = 'waiting' | 'in_consultation' | 'pending' | 'completed' | 'all';

export default function DoctorWorkbenchPage(): React.JSX.Element {
  const [date, setDate] = React.useState<string>(() => getTodayLimaDate());
  const [activeTab, setActiveTab] = React.useState<WorkbenchTab>('waiting');
  const [workbench, setWorkbench] = React.useState<DoctorWorkbenchResponse | null>(null);
  const [selectedConsultation, setSelectedConsultation] =
    React.useState<ConsultationDetailRecord | null>(null);
  const [patientHistory, setPatientHistory] = React.useState<PatientClinicalHistoryResponse | null>(
    null,
  );
  const [showCatalogs, setShowCatalogs] = React.useState(false);
  const [showQueue, setShowQueue] = React.useState(true);
  const [showHistorySidebar, setShowHistorySidebar] = React.useState(false);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadWorkbench = React.useCallback(async (targetDate: string): Promise<void> => {
    setLoading(true);
    setError(null);
    const res = await clinicalApi.getDoctorWorkbench(new URLSearchParams({ date: targetDate }));
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No está autorizado o no se pudo cargar la bandeja médica del día');
      setWorkbench(null);
      return;
    }
    setWorkbench(res.data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void clinicalApi.getDoctorWorkbench(new URLSearchParams({ date })).then((res) => {
      if (!active) return;
      if (!res.ok || !res.data) {
        setError(res.error ?? 'No está autorizado o no se pudo cargar la bandeja médica del día');
        setWorkbench(null);
        return;
      }
      setError(null);
      setWorkbench(res.data);
    });
    return () => {
      active = false;
    };
  }, [date]);

  // Auto-actualizar bandeja médica silenciosamente cada 10s solo cuando no hay consulta/modal abierto
  useLiveRefresh(
    async () => {
      const res = await clinicalApi.getDoctorWorkbench(new URLSearchParams({ date }));
      if (res.ok && res.data) {
        setWorkbench(res.data);
      }
    },
    { enabled: !selectedConsultation && !showCatalogs, intervalMs: 10_000 },
  );

  async function loadPatientHistory(patientId: string): Promise<void> {
    const res = await clinicalApi.getPatientClinicalHistory(patientId);
    if (res.ok && res.data) {
      setPatientHistory(res.data);
    }
  }

  async function handleOpenAppointment(item: WorkbenchAppointmentItem): Promise<void> {
    setError(null);
    await loadPatientHistory(item.patient.id);

    if (item.consultation) {
      const res = await clinicalApi.getConsultation(item.consultation.id);
      if (res.ok && res.data) {
        setSelectedConsultation(res.data);
        setShowQueue(false);
      } else {
        setError(res.error ?? 'No se pudo cargar la consulta');
      }
      return;
    }

    const startRes = await clinicalApi.startConsultation({
      appointmentId: item.appointmentId,
      ...(item.reason ? { chiefComplaint: item.reason } : {}),
    });
    if (!startRes.ok || !startRes.data) {
      setError(startRes.error ?? 'No se pudo iniciar la consulta médica');
      return;
    }
    setSelectedConsultation(startRes.data);
    setShowQueue(false);
    await loadWorkbench(date);
    await loadPatientHistory(item.patient.id);
  }

  async function handleSelectHistoricalConsultation(consultationId: string): Promise<void> {
    const res = await clinicalApi.getConsultation(consultationId);
    if (res.ok && res.data) {
      setSelectedConsultation(res.data);
      setShowQueue(false);
    }
  }

  async function handleOpenPrescriptionPdf(prescriptionId: string): Promise<void> {
    setError(null);
    const res = await clinicalApi.downloadPrescriptionPdf(prescriptionId);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo generar o descargar el PDF de la receta');
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleOpenDocument(documentId: string): Promise<void> {
    setError(null);
    const res = await clinicalApi.downloadDocument(documentId);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No está autorizado o no se pudo abrir el documento privado');
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const listItems: WorkbenchAppointmentItem[] = React.useMemo(() => {
    if (!workbench) return [];
    switch (activeTab) {
      case 'waiting':
        return workbench.waitingAppointments;
      case 'in_consultation':
        return workbench.inConsultationAppointments;
      case 'pending':
        return workbench.pendingAppointments;
      case 'completed':
        return workbench.completedAppointments;
      case 'all':
        return workbench.patientsOfDay;
    }
  }, [workbench, activeTab]);

  return (
    <div className="space-y-5">
      {/* Encabezado compacto */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground">
            <Stethoscope className="h-5 w-5 text-primary" />
            Cabina del Médico · Historia Clínica Electrónica
          </h1>
          {!selectedConsultation || showQueue ? (
            <p className="text-xs text-muted-foreground">
              Sala de espera, consulta SOAP + CIE-10, receta DCI (DIGEMID) y órdenes de laboratorio.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectedConsultation ? (
            <Button
              size="sm"
              variant={showQueue ? 'secondary' : 'outline'}
              onClick={() => setShowQueue((prev) => !prev)}
            >
              <Users className="h-3.5 w-3.5" />
              {showQueue ? 'Ocultar cola' : `Cola del día (${workbench?.summary.waitingCount ?? 0})`}
            </Button>
          ) : null}
          <Input
            type="date"
            className="h-8 w-36 text-xs"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          <Button size="sm" variant="outline" onClick={() => setDate(getTodayLimaDate())}>
            Hoy
          </Button>
          <Button size="sm" variant="outline" onClick={() => void loadWorkbench(date)}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Actualizar
          </Button>
          <Button
            size="sm"
            variant={showCatalogs ? 'secondary' : 'outline'}
            onClick={() => setShowCatalogs((p) => !p)}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Catálogos
          </Button>
        </div>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {error?.includes('perfil médico vinculado') ? (
        <Alert variant="info">
          Esta cuenta tiene el rol <strong>MEDICO</strong>, pero aún no tiene su ficha profesional
          (CMP, código corto y especialidad) registrada. Ingrese con una cuenta{' '}
          <strong>ADMIN</strong> a <strong>Finanzas y Staff → Médicos → Registrar Médico</strong> y
          seleccione <strong>Vincular cuenta existente</strong> para activar este consultorio.
        </Alert>
      ) : null}

      {showCatalogs ? <CatalogImportModal onClose={() => setShowCatalogs(false)} /> : null}

      {/* AVISO DESTACADO: PACIENTES QUE YA REGRESARON DE LABORATORIO CON RESULTADOS LISTOS */}
      {workbench &&
      !selectedConsultation &&
      workbench.inConsultationAppointments.some(
        (a) => (a.labSummary?.completedLabCount ?? 0) > 0,
      ) ? (
        <div className="rounded-lg border border-emerald-400 bg-emerald-50 p-3 text-xs">
          <div className="mb-2 flex items-center gap-2 font-bold text-emerald-900">
            <FlaskConical className="h-4 w-4 text-emerald-700" />
            Resultados de Laboratorio listos para revisar y continuar consulta:
          </div>
          <div className="flex flex-wrap gap-2">
            {workbench.inConsultationAppointments
              .filter((a) => (a.labSummary?.completedLabCount ?? 0) > 0)
              .map((a) => (
                <div
                  key={a.appointmentId}
                  className="flex items-center gap-2 rounded-md border border-emerald-300 bg-white px-2.5 py-1.5"
                >
                  <span className="font-semibold text-foreground">{a.patient.fullName}</span>
                  <Badge variant="success" className="text-[10px]">
                    {a.labSummary?.completedLabCount} resultado(s)
                  </Badge>
                  <Button
                    size="sm"
                    className="h-6 bg-emerald-700 px-2 text-[11px] text-white hover:bg-emerald-800"
                    onClick={() => void handleOpenAppointment(a)}
                  >
                    Ver resultados y continuar
                  </Button>
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {/* KPIs y cola del día (se colapsan automáticamente al abrir una consulta) */}
      {workbench && (!selectedConsultation || showQueue) ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => setActiveTab('waiting')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              activeTab === 'waiting'
                ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200'
                : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">En espera</p>
            <p className="text-xl font-bold text-amber-800">{workbench.summary.waitingCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('in_consultation')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              activeTab === 'in_consultation'
                ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200'
                : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">En consulta</p>
            <p className="text-xl font-bold text-indigo-800">
              {workbench.summary.inConsultationCount}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              activeTab === 'pending'
                ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-200'
                : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">Citas pendientes</p>
            <p className="text-xl font-bold text-sky-800">{workbench.summary.pendingCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              activeTab === 'completed'
                ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">Atendidas hoy</p>
            <p className="text-xl font-bold text-emerald-800">{workbench.summary.completedCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              activeTab === 'all'
                ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">Pacientes del día</p>
            <p className="text-xl font-bold text-foreground">{workbench.summary.totalToday}</p>
          </button>
        </div>
      ) : null}

      {/* Lista de pacientes/citas del día */}
      {workbench && (!selectedConsultation || showQueue) ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" />
              {activeTab === 'waiting'
                ? 'Citas en Espera (ordenadas por prioridad y llegada)'
                : activeTab === 'in_consultation'
                  ? 'Pacientes en Consulta'
                  : activeTab === 'pending'
                    ? 'Citas Pendientes (Programadas)'
                    : activeTab === 'completed'
                      ? 'Atenciones Finalizadas del Día'
                      : 'Todos los Pacientes del Día'}
            </CardTitle>
            <CardDescription>
              Haga clic en un paciente para ver su historial, alergias destacadas, antecedentes y
              registrar la atención.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {listItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No hay pacientes en esta categoría para el {date}.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {listItems.map((item) => {
                  const statusMeta = STATUS_META[item.status];
                  const isActive = selectedConsultation?.appointment.id === item.appointmentId;
                  return (
                    <div
                      key={item.appointmentId}
                      className={cn(
                        'flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs transition-colors',
                        isActive
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border bg-card',
                      )}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-foreground">
                            {item.patient.fullName}
                          </span>
                          <Badge variant="outline" className={statusMeta.badgeClass}>
                            {statusMeta.label}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          <Clock className="mr-1 inline h-3 w-3" />
                          {item.startTime} · {item.specialty.name} · HC{' '}
                          {item.patient.medicalRecordNumber}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {item.waitingQueue ? (
                            <Badge
                              variant="outline"
                              className={PRIORITY_META[item.waitingQueue.priority].badgeClass}
                            >
                              {item.waitingQueue.ticketNumber} ·{' '}
                              {PRIORITY_META[item.waitingQueue.priority].label}
                            </Badge>
                          ) : null}
                          {item.patient.activeAllergiesCount > 0 ? (
                            <Badge
                              variant="warning"
                              className={cn(
                                item.patient.hasSevereAllergy &&
                                  'border-rose-400 bg-rose-100 text-rose-900',
                              )}
                            >
                              <AlertTriangle className="mr-1 h-3 w-3" />
                              Alergias ({item.patient.activeAllergiesCount})
                            </Badge>
                          ) : null}
                          {(item.labSummary?.completedLabCount ?? 0) > 0 ? (
                            <Badge
                              variant="success"
                              className="border-emerald-400 bg-emerald-100 text-emerald-900"
                            >
                              <FlaskConical className="mr-1 h-3 w-3" />
                              Resultados Lab listos ({item.labSummary?.completedLabCount})
                            </Badge>
                          ) : null}
                          {(item.labSummary?.pendingLabCount ?? 0) > 0 ? (
                            <Badge
                              variant="warning"
                              className="border-amber-400 bg-amber-50 text-amber-900"
                            >
                              <FlaskConical className="mr-1 h-3 w-3" />
                              Esperando Lab ({item.labSummary?.pendingLabCount})
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex justify-end gap-1.5 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => void loadPatientHistory(item.patient.id)}
                        >
                          <CalendarDays className="h-3 w-3" />
                          Historial
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => void handleOpenAppointment(item)}
                        >
                          {item.consultation
                            ? item.consultation.status === 'IN_PROGRESS'
                              ? 'Continuar consulta'
                              : 'Ver consulta'
                            : 'Atender paciente'}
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

      {/* Cabina del Médico (Vista SGSS limpia a ancho completo; panel de antecedentes opcional) */}
      {patientHistory || selectedConsultation ? (
        <div
          className={cn(
            'grid grid-cols-1 items-start gap-4',
            patientHistory && showHistorySidebar
              ? 'xl:grid-cols-[280px_minmax(0,1fr)]'
              : 'xl:grid-cols-1',
          )}
        >
          {patientHistory && showHistorySidebar ? (
            <div className="min-w-0">
              <PatientClinicalSidebar
                history={patientHistory}
                activeConsultationId={selectedConsultation?.id ?? null}
                onSelectConsultation={(id) => void handleSelectHistoricalConsultation(id)}
                onRefreshHistory={() => loadPatientHistory(patientHistory.patient.id)}
                onOpenPrescriptionPdf={handleOpenPrescriptionPdf}
                onOpenDocument={handleOpenDocument}
              />
            </div>
          ) : null}

          <div className="min-w-0">
            {selectedConsultation ? (
              <ConsultationWorkspace
                key={`${selectedConsultation.id}-v${selectedConsultation.version}-${selectedConsultation.status}`}
                consultation={selectedConsultation}
                patientSex={
                  patientHistory?.patient.biologicalSex ?? selectedConsultation.patient.biologicalSex
                }
                patientAllergies={(
                  patientHistory?.highlightedAllergies ??
                  selectedConsultation.patient.highlightedAllergies ??
                  []
                ).map((a) => a.allergenName)}
                previousConsultations={patientHistory?.previousConsultations ?? []}
                onSelectConsultation={(id) => void handleSelectHistoricalConsultation(id)}
                showHistorySidebar={showHistorySidebar}
                onToggleHistorySidebar={() => setShowHistorySidebar((prev) => !prev)}
                showQueue={showQueue}
                queueCount={workbench?.summary.waitingCount ?? 0}
                onToggleQueue={() => setShowQueue((prev) => !prev)}
                onReturnToQueue={() => {
                  setSelectedConsultation(null);
                  setShowQueue(true);
                  setActiveTab('waiting');
                  void loadWorkbench(date);
                }}
                onUpdated={(updated) => {
                  setSelectedConsultation(updated);
                  void loadWorkbench(date);
                  void loadPatientHistory(updated.patient.id);
                }}
                onOpenPrescriptionPdf={handleOpenPrescriptionPdf}
              />
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  Seleccione &quot;Atender paciente&quot; en la cola del día para abrir la historia
                  clínica de la consulta.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
