'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  FileSpreadsheet,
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
    await loadWorkbench(date);
    await loadPatientHistory(item.patient.id);
  }

  async function handleSelectHistoricalConsultation(consultationId: string): Promise<void> {
    const res = await clinicalApi.getConsultation(consultationId);
    if (res.ok && res.data) {
      setSelectedConsultation(res.data);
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
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Stethoscope className="h-6 w-6 text-primary" />
            Pantalla del Médico · Historia Clínica Electrónica
          </h1>
          <p className="text-sm text-muted-foreground">
            Pacientes del día, sala de espera, consulta clínica (SOAP, signos vitales, CIE-10),
            recetas PDF y seguridad clínica.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            className="w-40"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          <Button size="sm" variant="outline" onClick={() => setDate(getTodayLimaDate())}>
            Hoy
          </Button>
          <Button size="sm" variant="outline" onClick={() => void loadWorkbench(date)}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Actualizar
          </Button>
          <Button
            size="sm"
            variant={showCatalogs ? 'secondary' : 'outline'}
            onClick={() => setShowCatalogs((p) => !p)}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Catálogos CIE-10 / Excel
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

      {/* KPIs de la bandeja del día */}
      {workbench ? (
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
      {workbench ? (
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

      {/* Área clínica activa: Sidebar de Historial/Alergias/Antecedentes + Workspace de Consulta */}
      {patientHistory || selectedConsultation ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {patientHistory ? (
            <div className="xl:col-span-4">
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

          <div className={patientHistory ? 'xl:col-span-8' : 'xl:col-span-12'}>
            {selectedConsultation ? (
              <ConsultationWorkspace
                key={`${selectedConsultation.id}-v${selectedConsultation.version}-${selectedConsultation.status}`}
                consultation={selectedConsultation}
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
                  Seleccione &quot;Atender paciente&quot; o haga clic en una atención anterior en el
                  panel izquierdo para visualizar o registrar la historia clínica.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
