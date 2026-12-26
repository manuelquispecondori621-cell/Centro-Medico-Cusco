'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileHeart,
  HeartPulse,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PrintableDocumentModal } from '@/components/documents/PrintableDocumentModal';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { type ConsultationDetailRecord, type PatientRecord, clinicalApi } from '@/lib/clinical-api';
import { PatientQuickPicker } from '../agenda/components/PatientQuickPicker';

function ClinicalHistoryContent(): React.JSX.Element {
  const searchParams = useSearchParams();
  const initialPatientId = searchParams.get('patientId') ?? '';

  const [selectedPatient, setSelectedPatient] = React.useState<PatientRecord | null>(null);
  const [inspectConsultation, setInspectConsultation] =
    React.useState<ConsultationDetailRecord | null>(null);
  const [selectedAttentionIndex, setSelectedAttentionIndex] = React.useState(0);
  const [attentionDateFilter, setAttentionDateFilter] = React.useState('');
  const [printReportOpen, setPrintReportOpen] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const activePatientId = selectedPatient?.id ?? initialPatientId;

  const historyQuery = useQuery({
    queryKey: ['clinical-history', activePatientId],
    enabled: Boolean(activePatientId),
    queryFn: async () => {
      const res = await clinicalApi.getPatientClinicalHistory(activePatientId);
      if (!res.ok || !res.data) {
        throw new Error(res.error ?? 'No se pudo cargar la historia clínica del paciente.');
      }
      return res.data;
    },
  });

  const vitalsChartData = React.useMemo(() => {
    const consultations = historyQuery.data?.previousConsultations ?? [];
    return [...consultations]
      .reverse()
      .filter((c) => Boolean(c.latestVitalSign))
      .map((c) => ({
        date: c.startedAt.slice(0, 10),
        sistolica: c.latestVitalSign?.systolicBpMmhg ?? undefined,
        diastolica: c.latestVitalSign?.diastolicBpMmhg ?? undefined,
        fc: c.latestVitalSign?.heartRateBpm ?? undefined,
        imc: c.latestVitalSign?.bmi ?? undefined,
      }));
  }, [historyQuery.data]);

  async function handleInspect(id: string): Promise<void> {
    setActionError(null);
    const res = await clinicalApi.getConsultation(id);
    if (!res.ok || !res.data) {
      setActionError(res.error ?? 'No se pudo cargar el detalle de la atención.');
      return;
    }
    setInspectConsultation(res.data);
  }

  async function handleOpenPatientBlankRecord(patientId: string): Promise<void> {
    setActionError(null);
    const res = await clinicalApi.downloadPatientBlankRecordPdf(patientId);
    if (!res.ok || !res.data) {
      setActionError(res.error ?? 'No se pudo generar la Historia Clínica en blanco.');
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleOpenPatientBlankPrescription(patientId: string): Promise<void> {
    setActionError(null);
    const res = await clinicalApi.downloadPatientBlankPrescriptionPdf(patientId);
    if (!res.ok || !res.data) {
      setActionError(res.error ?? 'No se pudo generar la Receta Médica en blanco.');
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleDownloadPrescription(prescriptionId: string): Promise<void> {
    setActionError(null);
    const res = await clinicalApi.downloadPrescriptionPdf(prescriptionId);
    if (!res.ok || !res.data) {
      setActionError(res.error ?? 'No se pudo descargar el PDF de la receta.');
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const columns = React.useMemo<ColumnDef<ConsultationDetailRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'startedAt',
        header: 'Fecha',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {row.original.startedAt.slice(0, 10)}
          </span>
        ),
      },
      {
        accessorKey: 'consultationCode',
        header: 'Código',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">{row.original.consultationCode}</span>
        ),
      },
      {
        id: 'specialty',
        header: 'Especialidad / Médico',
        accessorFn: (r) => `${r.specialty.name} ${r.doctor.fullName}`,
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium">{row.original.specialty.name}</p>
            <p className="text-xs text-muted-foreground">{row.original.doctor.fullName}</p>
          </div>
        ),
      },
      {
        id: 'diagnoses',
        header: 'Diagnósticos CIE-10',
        accessorFn: (r) => r.diagnoses.map((d) => `${d.code} ${d.description}`).join(' '),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.diagnoses.length === 0 ? (
              <span className="text-xs text-muted-foreground">—</span>
            ) : (
              row.original.diagnoses.map((d) => (
                <Badge key={d.id} variant="outline" className="text-[11px]">
                  {d.code}
                </Badge>
              ))
            )}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => (
          <Badge variant={row.original.isFinalized ? 'success' : 'warning'}>
            {row.original.isFinalized ? 'Firmada' : row.original.status}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Detalle',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => void handleInspect(row.original.id)}>
              <Eye className="h-3.5 w-3.5" />
              Ver SOAP
            </Button>
            {row.original.prescriptions.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant="ghost"
                onClick={() => void handleDownloadPrescription(p.id)}
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </Button>
            ))}
          </div>
        ),
      },
    ],
    [],
  );

  const history = historyQuery.data;
  const totalAntecedents = history
    ? history.antecedents.personal.length + history.antecedents.family.length
    : 0;

  const filteredAttentions = React.useMemo(() => {
    const list = history?.previousConsultations ?? [];
    if (!attentionDateFilter.trim()) return list;
    return list.filter((c) => c.startedAt.startsWith(attentionDateFilter.trim()));
  }, [history?.previousConsultations, attentionDateFilter]);

  const activeAttention =
    filteredAttentions[Math.min(selectedAttentionIndex, Math.max(0, filteredAttentions.length - 1))] ??
    null;

  React.useEffect(() => {
    setSelectedAttentionIndex(0);
  }, [activePatientId, attentionDateFilter]);

  const detailedAgeText = history
    ? `${history.patient.calculatedAge.years} años, ${history.patient.calculatedAge.months} meses, ${history.patient.calculatedAge.days} días`
    : '—';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Historia Clínica Electrónica (HCE)"
        title="Historia clínica"
        description="Expediente clínico longitudinal del paciente: alergias destacadas, antecedentes, curva de signos vitales, atenciones SOAP y recetas."
      />

      <Card>
        <CardContent className="pt-5">
          <PatientQuickPicker selectedPatient={selectedPatient} onSelect={setSelectedPatient} />
        </CardContent>
      </Card>

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}
      {historyQuery.error ? (
        <Alert variant="error">
          {historyQuery.error instanceof Error
            ? historyQuery.error.message
            : 'Error cargando historia clínica'}
        </Alert>
      ) : null}

      {!activePatientId ? (
        <EmptyState
          icon={FileHeart}
          title="Seleccione un paciente para abrir su Historia Clínica"
          description="Busque por nombre, apellidos, DNI o número de historia clínica (HC) en el buscador superior."
        />
      ) : historyQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : history ? (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-lg">{history.patient.fullName}</CardTitle>
                    <Badge variant="default">{history.patient.medicalRecordNumber}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleOpenPatientBlankRecord(history.patient.id)}
                    >
                      <Printer className="mr-1 h-3.5 w-3.5" />
                      HC en blanco
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleOpenPatientBlankPrescription(history.patient.id)}
                    >
                      <Printer className="mr-1 h-3.5 w-3.5" />
                      Receta a mano
                    </Button>
                  </div>
                </div>
                <CardDescription>
                  Edad detallada: <strong>{detailedAgeText}</strong> · Sexo:{' '}
                  {history.patient.biologicalSex} · Grupo sanguíneo:{' '}
                  {history.patient.bloodType ?? 'No registrado'}
                  {history.patient.primaryIdentifier
                    ? ` · ${history.patient.primaryIdentifier.identifierType}: ${history.patient.primaryIdentifier.identifierNumber}`
                    : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-muted-foreground">
                <p>
                  Antecedentes registrados:{' '}
                  <strong className="text-foreground">{totalAntecedents}</strong> · Atenciones
                  previas:{' '}
                  <strong className="text-foreground">
                    {history.previousConsultations.length}
                  </strong>{' '}
                  · Resultados auxiliares:{' '}
                  <strong className="text-foreground">
                    {history.authorizedAncillaryResults?.length ?? 0}
                  </strong>
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                history.highlightedAllergies.length > 0
                  ? 'border-red-300 bg-red-50/70'
                  : 'border-emerald-200 bg-emerald-50/40'
              }
            >
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  {history.highlightedAllergies.length > 0 ? (
                    <ShieldAlert className="h-4 w-4 text-red-700" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-emerald-700" />
                  )}
                  Alergias Activas ({history.highlightedAllergies.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {history.highlightedAllergies.length === 0 ? (
                  <p className="text-xs text-emerald-800">Sin alergias activas registradas.</p>
                ) : (
                  history.highlightedAllergies.map((a) => (
                    <div key={a.id} className="rounded-md bg-white/80 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-red-800">{a.allergenName}</span>
                      <span className="ml-1.5 text-red-700">({a.severity})</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {vitalsChartData.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <HeartPulse className="h-4 w-4 text-primary" />
                  Evolución Longitudinal de Signos Vitales
                </CardTitle>
                <CardDescription>
                  Presión arterial (mmHg), frecuencia cardíaca (lpm) e IMC registrados en consultas.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={vitalsChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="sistolica"
                      name="PA Sistólica"
                      stroke="#0f4c81"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="diastolica"
                      name="PA Diastólica"
                      stroke="#0d9488"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="fc"
                      name="FC (lpm)"
                      stroke="#d97706"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          ) : null}

          {/* Visor de Acto Médico (Referencia SGSS EsSalud): navegación Anterior/Siguiente, fecha, acordeones y trazabilidad */}
          {history.previousConsultations.length > 0 ? (
            <Card className="border-[#163F73]/25">
              <CardHeader className="space-y-3 border-b border-border bg-[#F7FAFC]/80 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base text-[#163F73]">
                      Visualizador de Atenciones del Acto Médico (Formato Clínico Estructurado)
                    </CardTitle>
                    <CardDescription>
                      Navegue por número de atención o fecha con secciones clínicas colapsables y
                      sello de auditoría por bloque.
                    </CardDescription>
                  </div>
                  {activeAttention ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleInspect(activeAttention.id)}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Informe / Imprimir
                    </Button>
                  ) : null}
                </div>

                {/* Barra de navegación SGSS: Anterior / Selector N° Atención / Siguiente / Filtro Fecha */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={selectedAttentionIndex <= 0}
                    onClick={() => setSelectedAttentionIndex((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Anterior
                  </Button>
                  <Select
                    className="h-8 w-64 text-xs"
                    value={String(
                      Math.min(selectedAttentionIndex, Math.max(0, filteredAttentions.length - 1)),
                    )}
                    onChange={(e) => setSelectedAttentionIndex(Number(e.target.value))}
                  >
                    {filteredAttentions.length === 0 ? (
                      <option value="0">Sin atenciones para esa fecha</option>
                    ) : (
                      filteredAttentions.map((c, idx) => (
                        <option key={c.id} value={String(idx)}>
                          #{filteredAttentions.length - idx} · {c.consultationCode} (
                          {c.startedAt.slice(0, 10)}) — {c.specialty.name}
                        </option>
                      ))
                    )}
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={selectedAttentionIndex >= filteredAttentions.length - 1}
                    onClick={() =>
                      setSelectedAttentionIndex((i) =>
                        Math.min(filteredAttentions.length - 1, i + 1),
                      )
                    }
                  >
                    Siguiente
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Fecha:</span>
                    <Input
                      type="date"
                      className="h-8 w-36 text-xs"
                      value={attentionDateFilter}
                      onChange={(e) => setAttentionDateFilter(e.target.value)}
                    />
                    {attentionDateFilter ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setAttentionDateFilter('')}
                      >
                        Todas
                      </Button>
                    ) : null}
                  </div>
                </div>
              </CardHeader>

              {activeAttention ? (
                <CardContent className="space-y-3 pt-4 text-xs">
                  {/* Cabecera administrativa del Acto de Salud */}
                  <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">
                        ID Acto de Salud
                      </p>
                      <p className="font-mono font-semibold text-[#163F73]">
                        {activeAttention.consultationCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">
                        Fecha y Hora
                      </p>
                      <p className="font-mono">
                        {activeAttention.startedAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">
                        Área / Servicio
                      </p>
                      <p className="font-medium">
                        Consulta Externa · {activeAttention.specialty.name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">
                        Profesional Asistencial
                      </p>
                      <p className="font-medium">
                        {activeAttention.doctor.fullName} (CMP {activeAttention.doctor.cmpNumber})
                      </p>
                    </div>
                  </div>

                  {/* Acordeones colapsables SGSS */}
                  <details open className="rounded-lg border border-border bg-white p-3">
                    <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#163F73]">
                      <span>1. Anamnesis / Motivo de Consulta</span>
                      <span className="font-mono text-[10px] font-normal text-muted-foreground">
                        Auditoría: {activeAttention.doctor.fullName} ·{' '}
                        {activeAttention.startedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-foreground">
                      {activeAttention.anamnesis ||
                        activeAttention.soap.subjective ||
                        activeAttention.chiefComplaint ||
                        'Sin registro de anamnesis.'}
                    </p>
                  </details>

                  <details open className="rounded-lg border border-border bg-white p-3">
                    <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#163F73]">
                      <span>2. Signos Vitales y Antropometría</span>
                      <span className="font-mono text-[10px] font-normal text-muted-foreground">
                        {activeAttention.latestVitalSign
                          ? `Registrado: ${activeAttention.latestVitalSign.recordedAt.slice(0, 16).replace('T', ' ')}`
                          : 'Sin toma registrada'}
                      </span>
                    </summary>
                    {activeAttention.latestVitalSign ? (
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="rounded border bg-[#EDF7F8] p-2">
                          <span className="text-[10px] text-muted-foreground">Peso:</span>{' '}
                          <strong className="text-[#163F73]">
                            {activeAttention.latestVitalSign.weightKg ?? '—'} kg
                          </strong>
                        </div>
                        <div className="rounded border bg-[#EDF7F8] p-2">
                          <span className="text-[10px] text-muted-foreground">Talla:</span>{' '}
                          <strong className="text-[#163F73]">
                            {activeAttention.latestVitalSign.heightCm ?? '—'} cm
                          </strong>
                        </div>
                        <div className="rounded border bg-muted/20 p-2">
                          <span className="text-[10px] text-muted-foreground">PA:</span>{' '}
                          <strong>
                            {activeAttention.latestVitalSign.systolicBpMmhg ?? '—'}/
                            {activeAttention.latestVitalSign.diastolicBpMmhg ?? '—'} mmHg
                          </strong>
                        </div>
                        <div className="rounded border bg-muted/20 p-2">
                          <span className="text-[10px] text-muted-foreground">FC / Temp / SpO₂:</span>{' '}
                          <strong>
                            {activeAttention.latestVitalSign.heartRateBpm ?? '—'} lpm ·{' '}
                            {activeAttention.latestVitalSign.temperatureCelsius ?? '—'} °C ·{' '}
                            {activeAttention.latestVitalSign.oxygenSaturationPct ?? '—'}%
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-muted-foreground">
                        No se registraron signos vitales en esta atención.
                      </p>
                    )}
                  </details>

                  <details open className="rounded-lg border border-border bg-white p-3">
                    <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#163F73]">
                      <span>3. Examen Clínico y Nota de Evolución (SOAP)</span>
                      <span className="font-mono text-[10px] font-normal text-muted-foreground">
                        Estado: {activeAttention.isFinalized ? 'Firmado' : activeAttention.status}
                        {activeAttention.signedAt
                          ? ` · ${activeAttention.signedAt.slice(0, 16).replace('T', ' ')}`
                          : ''}
                      </span>
                    </summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div className="rounded border p-2.5">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          O) Objetivo / Examen Clínico
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {activeAttention.physicalExam || activeAttention.soap.objective || '—'}
                        </p>
                      </div>
                      <div className="rounded border p-2.5">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          A) Apreciación Clínica
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {activeAttention.assessment || activeAttention.soap.assessment || '—'}
                        </p>
                      </div>
                    </div>
                  </details>

                  <details open className="rounded-lg border border-border bg-white p-3">
                    <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#163F73]">
                      <span>4. Diagnósticos CIE-10 ({activeAttention.diagnoses.length})</span>
                    </summary>
                    {activeAttention.diagnoses.length === 0 ? (
                      <p className="mt-2 text-muted-foreground">Sin diagnósticos registrados.</p>
                    ) : (
                      <div className="mt-2 overflow-hidden rounded border">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-muted/50 text-[10px] uppercase">
                            <tr>
                              <th className="w-24 px-2.5 py-1.5">Código CIE-10</th>
                              <th className="px-2.5 py-1.5">Descripción</th>
                              <th className="w-28 px-2.5 py-1.5 text-right">Tipo</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeAttention.diagnoses.map((d) => (
                              <tr key={d.id} className="border-t">
                                <td className="px-2.5 py-1.5 font-mono font-bold text-[#163F73]">
                                  {d.code}
                                </td>
                                <td className="px-2.5 py-1.5">{d.description}</td>
                                <td className="px-2.5 py-1.5 text-right font-semibold uppercase">
                                  {d.diagnosisTypeLabel}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </details>

                  <details open className="rounded-lg border border-border bg-white p-3">
                    <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#163F73]">
                      <span>5. Plan de Trabajo y Seguimiento</span>
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-foreground">
                      {activeAttention.clinicalPlan ||
                        activeAttention.soap.plan ||
                        'Sin plan de trabajo registrado.'}
                    </p>
                    {activeAttention.recommendations ? (
                      <p className="mt-2 rounded bg-amber-50 p-2 text-amber-900">
                        <strong>Recomendaciones / Signos de alarma:</strong>{' '}
                        {activeAttention.recommendations}
                      </p>
                    ) : null}
                  </details>
                </CardContent>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historial de Atenciones Clínicas</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={columns}
                data={history.previousConsultations}
                searchPlaceholder="Buscar por código, especialidad o CIE-10..."
                emptyTitle="Sin atenciones registradas"
                emptyDescription="Las consultas firmadas o en borrador de este paciente aparecerán aquí."
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Dialog
        open={Boolean(inspectConsultation)}
        onOpenChange={(o) => !o && setInspectConsultation(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Atención {inspectConsultation?.consultationCode} ·{' '}
              {inspectConsultation?.specialty.name}
            </DialogTitle>
            <DialogDescription>
              Médico: {inspectConsultation?.doctor.fullName} (CMP{' '}
              {inspectConsultation?.doctor.cmpNumber}) · Estado: {inspectConsultation?.status}
            </DialogDescription>
          </DialogHeader>
          {inspectConsultation ? (
            <div className="space-y-4 text-sm">
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPrintReportOpen(true)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir Informe Médico
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Subjetivo / Motivo
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {inspectConsultation.soap.subjective ||
                      inspectConsultation.chiefComplaint ||
                      '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Objetivo / Examen Físico
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {inspectConsultation.soap.objective || inspectConsultation.physicalExam || '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Evaluación (A)
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {inspectConsultation.soap.assessment || inspectConsultation.assessment || '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">Plan (P)</p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {inspectConsultation.soap.plan || inspectConsultation.clinicalPlan || '—'}
                  </p>
                </div>
              </div>

              {inspectConsultation.diagnoses.length > 0 ? (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    Diagnósticos CIE-10
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {inspectConsultation.diagnoses.map((d) => (
                      <Badge key={d.id} variant="outline">
                        {d.code} — {d.description} ({d.diagnosisTypeLabel})
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              {inspectConsultation.amendments.length > 0 ? (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    Addendas y Rectificaciones ({inspectConsultation.amendments.length})
                  </p>
                  <div className="space-y-2">
                    {inspectConsultation.amendments.map((n) => (
                      <div key={n.id} className="rounded-lg border border-border bg-muted/30 p-2.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <Badge variant="secondary">{n.amendmentKind}</Badge>
                          <span>
                            {n.author?.fullName ?? 'Médico'} ·{' '}
                            {n.createdAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs">{n.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {inspectConsultation ? (
        <PrintableDocumentModal
          open={printReportOpen}
          onOpenChange={setPrintReportOpen}
          documentTypeLabel="INFORME MÉDICO"
          documentCode={inspectConsultation.consultationCode}
          issuedAtLabel={`Atención: ${inspectConsultation.startedAt.slice(0, 16).replace('T', ' ')}`}
          doctorSignature={{
            fullName: inspectConsultation.doctor.fullName,
            specialtyName: inspectConsultation.specialty.name,
            cmpNumber: inspectConsultation.doctor.cmpNumber,
            rneNumber: inspectConsultation.doctor.rneNumber,
          }}
        >
          {/* Ficha de filiación del paciente */}
          <div className="print-avoid-break grid gap-3 rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] p-3.5 text-xs sm:grid-cols-3">
            <div className="sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Paciente
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#142638]">
                {historyQuery.data?.patient.fullName ?? '—'}
              </p>
              <p className="mt-0.5 text-[#536778]">
                Historia Clínica:{' '}
                <strong className="font-semibold text-[#163F73]">
                  {historyQuery.data?.patient.medicalRecordNumber ?? '—'}
                </strong>
              </p>
            </div>
            <div className="space-y-1 border-t border-[#D6E1E8] pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                  Especialidad
                </p>
                <p className="font-semibold text-[#138092]">{inspectConsultation.specialty.name}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                  Estado de atención
                </p>
                <p className="font-semibold text-[#142638]">{inspectConsultation.status}</p>
              </div>
            </div>
          </div>

          {/* Evaluación clínica SOAP */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 border-b border-[#D6E1E8] pb-1.5">
              <span className="h-3.5 w-1 rounded-full bg-[#138092]" />
              <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                Evaluación Clínica (Formato SOAP)
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3px] border-l-[#163F73] bg-white p-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#163F73]">
                  S · Subjetivo / Motivo de Consulta
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#142638]">
                  {inspectConsultation.soap.subjective || inspectConsultation.chiefComplaint || '—'}
                </p>
              </div>
              <div className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3px] border-l-[#138092] bg-white p-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#163F73]">
                  O · Objetivo / Examen Físico
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#142638]">
                  {inspectConsultation.soap.objective || inspectConsultation.physicalExam || '—'}
                </p>
              </div>
              <div className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3px] border-l-[#163F73] bg-white p-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#163F73]">
                  A · Apreciación / Evaluación Clínica
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#142638]">
                  {inspectConsultation.soap.assessment || inspectConsultation.assessment || '—'}
                </p>
              </div>
              <div className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3px] border-l-[#E7AE39] bg-[#FDF8EB]/45 p-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#163F73]">
                  P · Plan Terapéutico y Seguimiento
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#142638]">
                  {inspectConsultation.soap.plan || inspectConsultation.clinicalPlan || '—'}
                </p>
              </div>
            </div>
          </div>

          {inspectConsultation.diagnoses.length > 0 ? (
            <div className="print-avoid-break space-y-2">
              <div className="flex items-center gap-2 border-b border-[#D6E1E8] pb-1.5">
                <span className="h-3.5 w-1 rounded-full bg-[#138092]" />
                <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                  Diagnósticos Clínicos (CIE-10)
                </p>
              </div>
              <div className="overflow-hidden rounded-lg border border-[#D6E1E8]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7FAFC] text-[10.5px] uppercase tracking-wider text-[#536778]">
                    <tr>
                      <th className="w-24 px-3 py-2 font-bold">CIE-10</th>
                      <th className="px-3 py-2 font-bold">Descripción Diagnóstica</th>
                      <th className="w-28 px-3 py-2 text-right font-bold">Tipo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectConsultation.diagnoses.map((d) => (
                      <tr key={d.id} className="border-t border-[#E7EEF3]">
                        <td className="px-3 py-2">
                          <span className="inline-block rounded border border-[#B8DFE4] bg-[#EDF7F8] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#163F73]">
                            {d.code}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-medium text-[#142638]">{d.description}</td>
                        <td className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#536778]">
                          {d.diagnosisTypeLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </PrintableDocumentModal>
      ) : null}
    </div>
  );
}

export default function ClinicalHistoryPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <ClinicalHistoryContent />
    </React.Suspense>
  );
}
