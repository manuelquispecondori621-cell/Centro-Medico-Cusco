'use client';

import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  FileCheck2,
  FileText,
  FlaskConical,
  Lock,
  Pill,
  Plus,
  Save,
  Search,
  Trash2,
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
  type Cie10Item,
  clinicalApi,
  type ConsultationDetailRecord,
  type MedicationCatalogItem,
} from '@/lib/clinical-api';

interface ConsultationWorkspaceProps {
  consultation: ConsultationDetailRecord;
  onUpdated: (updated: ConsultationDetailRecord) => void;
  onOpenPrescriptionPdf: (prescriptionId: string) => Promise<void>;
}

interface DraftDiagnosisRow {
  cie10Id: string;
  code: string;
  description: string;
  diagnosisType: 'PRESUNTIVO' | 'DEFINITIVO' | 'REPETITIVO';
  isPrimary: boolean;
  clinicalNotes: string;
}

interface DraftRxItem {
  medicationId?: string;
  medicationName: string;
  commercialName: string;
  presentation: string;
  concentration: string;
  pharmaceuticalForm: string;
  dose: string;
  frequency: string;
  duration: string;
  administrationRoute: string;
  totalQuantity: string;
  quantityUnit: string;
  instructions: string;
}

function mapPrismaDiagType(t: string): 'PRESUNTIVO' | 'DEFINITIVO' | 'REPETITIVO' {
  if (t === 'DEFINITIVE') return 'DEFINITIVO';
  if (t === 'REPEATED') return 'REPETITIVO';
  return 'PRESUNTIVO';
}

function parseOptionalNumber(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function computeLiveBmi(weightStr: string, heightStr: string): string | null {
  const w = parseOptionalNumber(weightStr);
  const h = parseOptionalNumber(heightStr);
  if (!w || !h || w <= 0 || h <= 0) return null;
  const hm = h / 100;
  return (w / (hm * hm)).toFixed(2);
}

export function ConsultationWorkspace({
  consultation,
  onUpdated,
  onOpenPrescriptionPdf,
}: ConsultationWorkspaceProps): React.JSX.Element {
  const isFinalized = consultation.isFinalized;
  const storageKey = `clinica_hce_draft_${consultation.id}`;

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [isDirty, setIsDirty] = React.useState(false);

  // Clinical & SOAP fields
  const [fields, setFields] = React.useState({
    chiefComplaint: consultation.chiefComplaint ?? '',
    illnessDuration: consultation.illnessDuration ?? '',
    anamnesis: consultation.anamnesis ?? '',
    physicalExam: consultation.physicalExam ?? '',
    assessment: consultation.assessment ?? '',
    clinicalPlan: consultation.clinicalPlan ?? '',
    evolution: consultation.evolution ?? '',
    recommendations: consultation.recommendations ?? '',
    nextControlDate: consultation.nextControlDate ?? '',
    soapSubjective: consultation.soap.subjective ?? '',
    soapObjective: consultation.soap.objective ?? '',
    soapAssessment: consultation.soap.assessment ?? '',
    soapPlan: consultation.soap.plan ?? '',
  });

  // Vital signs
  const latestV = consultation.latestVitalSign;
  const [vitals, setVitals] = React.useState({
    systolicBpMmhg: latestV?.systolicBpMmhg != null ? String(latestV.systolicBpMmhg) : '',
    diastolicBpMmhg: latestV?.diastolicBpMmhg != null ? String(latestV.diastolicBpMmhg) : '',
    heartRateBpm: latestV?.heartRateBpm != null ? String(latestV.heartRateBpm) : '',
    respiratoryRateRpm:
      latestV?.respiratoryRateRpm != null ? String(latestV.respiratoryRateRpm) : '',
    temperatureCelsius:
      latestV?.temperatureCelsius != null ? String(latestV.temperatureCelsius) : '',
    oxygenSaturationPct:
      latestV?.oxygenSaturationPct != null ? String(latestV.oxygenSaturationPct) : '',
    weightKg: latestV?.weightKg != null ? String(latestV.weightKg) : '',
    heightCm: latestV?.heightCm != null ? String(latestV.heightCm) : '',
  });

  // Diagnoses CIE-10
  const [diagnoses, setDiagnoses] = React.useState<DraftDiagnosisRow[]>(() =>
    consultation.diagnoses.map((d) => ({
      cie10Id: d.cie10Id,
      code: d.code,
      description: d.description,
      diagnosisType: mapPrismaDiagType(d.diagnosisType),
      isPrimary: d.isPrimary,
      clinicalNotes: d.clinicalNotes ?? '',
    })),
  );
  const [cieQuery, setCieQuery] = React.useState('');
  const [cieResults, setCieResults] = React.useState<Cie10Item[]>([]);

  // Evolution note (during IN_PROGRESS)
  const [newEvolutionNote, setNewEvolutionNote] = React.useState('');

  // Amendments (after SIGNED_CLOSED)
  const [addendumContent, setAddendumContent] = React.useState('');
  const [addendumReason, setAddendumReason] = React.useState('');
  const [rectSection, setRectSection] = React.useState('ANAMNESIS');
  const [rectReason, setRectReason] = React.useState('');
  const [rectContent, setRectContent] = React.useState('');

  // Prescription builder
  const [medQuery, setMedQuery] = React.useState('');
  const [medResults, setMedResults] = React.useState<MedicationCatalogItem[]>([]);
  const [rxValidUntil, setRxValidUntil] = React.useState('');
  const [rxGeneralIndications, setRxGeneralIndications] = React.useState('');
  const [rxItems, setRxItems] = React.useState<DraftRxItem[]>([]);

  // Ancillary order builder from consultation
  const [orderType, setOrderType] = React.useState('LABORATORIO');
  const [orderStudyName, setOrderStudyName] = React.useState('');
  const [orderPriority, setOrderPriority] = React.useState('ROUTINE');
  const [orderIndication, setOrderIndication] = React.useState('');

  // Warn user on browser close/reload if unsaved draft exists
  React.useEffect(() => {
    if (!isDirty || isFinalized) return;
    const handler = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, isFinalized]);

  // Local backup in sessionStorage while editing draft
  React.useEffect(() => {
    if (isFinalized || !isDirty) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ fields, vitals, diagnoses }));
    } catch {
      // Ignore storage quota errors
    }
  }, [fields, vitals, diagnoses, isDirty, isFinalized, storageKey]);

  const liveBmi = computeLiveBmi(vitals.weightKg, vitals.heightCm);

  function buildDraftPayload(): Record<string, unknown> {
    const vitalPayload: Record<string, unknown> = {
      systolicBpMmhg: parseOptionalNumber(vitals.systolicBpMmhg),
      diastolicBpMmhg: parseOptionalNumber(vitals.diastolicBpMmhg),
      heartRateBpm: parseOptionalNumber(vitals.heartRateBpm),
      respiratoryRateRpm: parseOptionalNumber(vitals.respiratoryRateRpm),
      temperatureCelsius: parseOptionalNumber(vitals.temperatureCelsius),
      oxygenSaturationPct: parseOptionalNumber(vitals.oxygenSaturationPct),
      weightKg: parseOptionalNumber(vitals.weightKg),
      heightCm: parseOptionalNumber(vitals.heightCm),
    };
    const hasAnyVital = Object.values(vitalPayload).some((v) => v !== null);

    return {
      chiefComplaint: fields.chiefComplaint,
      illnessDuration: fields.illnessDuration || null,
      anamnesis: fields.anamnesis || null,
      physicalExam: fields.physicalExam || null,
      assessment: fields.assessment || null,
      clinicalPlan: fields.clinicalPlan || null,
      evolution: fields.evolution || null,
      recommendations: fields.recommendations || null,
      nextControlDate: fields.nextControlDate || null,
      soapSubjective: fields.soapSubjective || null,
      soapObjective: fields.soapObjective || null,
      soapAssessment: fields.soapAssessment || null,
      soapPlan: fields.soapPlan || null,
      ...(hasAnyVital ? { vitalSigns: vitalPayload } : {}),
      diagnoses: diagnoses.map((d) => ({
        cie10Id: d.cie10Id,
        diagnosisType: d.diagnosisType,
        isPrimary: d.isPrimary,
        ...(d.clinicalNotes.trim() ? { clinicalNotes: d.clinicalNotes.trim() } : {}),
      })),
      version: consultation.version,
    };
  }

  async function handleSaveDraft(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.saveConsultationDraft(consultation.id, buildDraftPayload());
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo guardar el borrador');
      return;
    }
    setIsDirty(false);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setNotice(`Borrador guardado correctamente (v${res.data.version})`);
    onUpdated(res.data);
  }

  async function handleFinalize(): Promise<void> {
    const confirmed = window.confirm(
      'Al finalizar y firmar la atención, los campos clínicos quedarán inmutables y solo podrán añadirse addendas o rectificaciones auditadas. ¿Desea continuar?',
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setNotice(null);
    // Envía el borrador actual atómicamente dentro de finalize para evitar pérdida de datos
    const res = await clinicalApi.finalizeConsultation(consultation.id, buildDraftPayload());
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo finalizar la consulta');
      return;
    }
    setIsDirty(false);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setNotice('Consulta finalizada y firmada correctamente. Cita marcada como ATENDIDA.');
    onUpdated(res.data);
  }

  async function handleSearchCie10(): Promise<void> {
    const res = await clinicalApi.searchCie10(cieQuery, 15);
    if (res.ok && res.data) {
      setCieResults(res.data.items);
    }
  }

  function addDiagnosisFromCatalog(item: Cie10Item): void {
    if (diagnoses.some((d) => d.cie10Id === item.id)) return;
    setDiagnoses((prev) => [
      ...prev,
      {
        cie10Id: item.id,
        code: item.code,
        description: item.description,
        diagnosisType: 'PRESUNTIVO',
        isPrimary: prev.length === 0,
        clinicalNotes: '',
      },
    ]);
    setIsDirty(true);
  }

  async function handleAddEvolutionNote(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (newEvolutionNote.trim().length < 3) return;
    setBusy(true);
    setError(null);
    const res = await clinicalApi.addEvolutionNote(consultation.id, newEvolutionNote.trim());
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo agregar la nota de evolución');
      return;
    }
    setNewEvolutionNote('');
    onUpdated(res.data);
  }

  async function handleAddAddendum(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await clinicalApi.addConsultationAddendum(consultation.id, {
      content: addendumContent.trim(),
      ...(addendumReason.trim() ? { reason: addendumReason.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar la addenda');
      return;
    }
    setAddendumContent('');
    setAddendumReason('');
    setNotice('Addenda registrada con autor y fecha sin alterar la atención original.');
    onUpdated(res.data);
  }

  async function handleAddRectification(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await clinicalApi.addConsultationRectification(consultation.id, {
      targetSection: rectSection,
      reason: rectReason.trim(),
      rectifiedContent: rectContent.trim(),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar la rectificación');
      return;
    }
    setRectReason('');
    setRectContent('');
    setNotice('Rectificación registrada conservando el registro original firmado.');
    onUpdated(res.data);
  }

  async function handleSearchMeds(): Promise<void> {
    const res = await clinicalApi.searchMedications(medQuery, 15);
    if (res.ok && res.data) {
      setMedResults(res.data.items);
    }
  }

  function addMedicationToRx(med: MedicationCatalogItem): void {
    setRxItems((prev) => [
      ...prev,
      {
        medicationId: med.id,
        medicationName: med.genericName,
        commercialName: med.commercialName ?? '',
        presentation: med.presentation ?? '',
        concentration: med.concentration,
        pharmaceuticalForm: med.pharmaceuticalForm,
        dose: '',
        frequency: '',
        duration: '',
        administrationRoute: med.administrationRoute,
        totalQuantity: '1',
        quantityUnit: 'Tabletas',
        instructions: '',
      },
    ]);
  }

  async function handleEmitPrescription(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (rxItems.length === 0) {
      setError('Agregue al menos un medicamento antes de emitir la receta');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.createPrescription({
      consultationId: consultation.id,
      ...(rxValidUntil ? { validUntil: rxValidUntil } : {}),
      ...(rxGeneralIndications.trim() ? { generalIndications: rxGeneralIndications.trim() } : {}),
      items: rxItems.map((it) => ({
        ...(it.medicationId ? { medicationId: it.medicationId } : {}),
        medicationName: it.medicationName.trim(),
        ...(it.commercialName.trim() ? { commercialName: it.commercialName.trim() } : {}),
        ...(it.presentation.trim() ? { presentation: it.presentation.trim() } : {}),
        concentration: it.concentration.trim(),
        pharmaceuticalForm: it.pharmaceuticalForm.trim(),
        dose: it.dose.trim(),
        frequency: it.frequency.trim(),
        duration: it.duration.trim(),
        administrationRoute: it.administrationRoute.trim(),
        totalQuantity: Number(it.totalQuantity),
        quantityUnit: it.quantityUnit.trim(),
        ...(it.instructions.trim() ? { instructions: it.instructions.trim() } : {}),
      })),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo emitir la receta médica');
      return;
    }
    setRxItems([]);
    setRxGeneralIndications('');
    setNotice(
      `Receta ${res.data.prescriptionNumber} emitida con copia inmutable de medicamentos y PDF listo.`,
    );
    const refreshed = await clinicalApi.getConsultation(consultation.id);
    if (refreshed.ok && refreshed.data) {
      onUpdated(refreshed.data);
    }
  }

  async function handleEmitAncillaryOrder(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (orderStudyName.trim().length < 3) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.createAncillaryOrder({
      patientId: consultation.patient.id,
      consultationId: consultation.id,
      ancillaryType: orderType,
      requestedStudyName: orderStudyName.trim(),
      priority: orderPriority,
      ...(orderIndication.trim() ? { clinicalIndication: orderIndication.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo emitir la orden auxiliar');
      return;
    }
    setOrderStudyName('');
    setOrderIndication('');
    setNotice(`Orden ${res.data.orderNumber} (${res.data.ancillaryTypeLabel}) enviada a bandeja.`);
    const refreshed = await clinicalApi.getConsultation(consultation.id);
    if (refreshed.ok && refreshed.data) {
      onUpdated(refreshed.data);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera de consulta y acciones de borrador/cierre */}
      <Card className={isFinalized ? 'border-emerald-400' : 'border-primary/40'}>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg">{consultation.consultationCode}</CardTitle>
                {isFinalized ? (
                  <Badge variant="success">
                    <Lock className="mr-1 h-3 w-3" />
                    {consultation.status === 'AMENDED'
                      ? 'Finalizada y Enmendada'
                      : 'Finalizada y Firmada'}
                  </Badge>
                ) : (
                  <Badge variant="warning">En curso · Borrador v{consultation.version}</Badge>
                )}
                {isDirty && !isFinalized ? (
                  <Badge variant="outline" className="border-amber-400 text-amber-800">
                    Cambios sin guardar
                  </Badge>
                ) : null}
              </div>
              <CardDescription className="mt-1">
                {consultation.specialty.name} · Dr(a). {consultation.doctor.fullName} (
                {consultation.doctor.professionalLicenseType} {consultation.doctor.cmpNumber}
                {consultation.doctor.rneNumber ? ` · RNE ${consultation.doctor.rneNumber}` : ''}) ·
                Cita {consultation.appointment.appointmentCode} ({consultation.appointment.date}{' '}
                {consultation.appointment.startTime})
              </CardDescription>
            </div>

            {!isFinalized ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleSaveDraft()}
                >
                  <Save className="h-4 w-4" />
                  Guardar borrador
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleFinalize()}
                >
                  <FileCheck2 className="h-4 w-4" />
                  Finalizar y firmar
                </Button>
              </div>
            ) : (
              <div className="text-right text-xs text-muted-foreground">
                <p className="font-medium text-emerald-800">
                  Firmada el{' '}
                  {consultation.signedAt
                    ? new Date(consultation.signedAt).toLocaleString('es-PE', {
                        timeZone: 'America/Lima',
                      })
                    : '-'}
                </p>
                <p>Registro clínico inmutable (solo addendas/rectificaciones)</p>
              </div>
            )}
          </div>
        </CardHeader>
        {error || notice ? (
          <CardContent className="space-y-2 pt-0">
            {error ? <Alert variant="error">{error}</Alert> : null}
            {notice ? <Alert variant="success">{notice}</Alert> : null}
          </CardContent>
        ) : null}
      </Card>

      {/* 1. SIGNOS VITALES + IMC CALCULADO */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-1.5 text-base">
              <Activity className="h-4 w-4 text-primary" />
              Signos Vitales y Antropometría
            </CardTitle>
            {liveBmi ? (
              <Badge variant="secondary" className="text-xs">
                IMC calculado: {liveBmi} kg/m²
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <Label className="text-xs">PA Sistólica (mmHg)</Label>
              <Input
                type="number"
                disabled={isFinalized}
                placeholder="120"
                value={vitals.systolicBpMmhg}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, systolicBpMmhg: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">PA Diastólica (mmHg)</Label>
              <Input
                type="number"
                disabled={isFinalized}
                placeholder="80"
                value={vitals.diastolicBpMmhg}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, diastolicBpMmhg: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Frec. Cardíaca (lpm)</Label>
              <Input
                type="number"
                disabled={isFinalized}
                placeholder="72"
                value={vitals.heartRateBpm}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, heartRateBpm: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Frec. Resp. (rpm)</Label>
              <Input
                type="number"
                disabled={isFinalized}
                placeholder="16"
                value={vitals.respiratoryRateRpm}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, respiratoryRateRpm: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Temperatura (°C)</Label>
              <Input
                type="number"
                step="0.1"
                disabled={isFinalized}
                placeholder="36.6"
                value={vitals.temperatureCelsius}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, temperatureCelsius: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">SpO2 (%)</Label>
              <Input
                type="number"
                step="0.1"
                disabled={isFinalized}
                placeholder="98"
                value={vitals.oxygenSaturationPct}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, oxygenSaturationPct: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Peso (kg)</Label>
              <Input
                type="number"
                step="0.1"
                disabled={isFinalized}
                placeholder="70.0"
                value={vitals.weightKg}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, weightKg: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Talla (cm)</Label>
              <Input
                type="number"
                step="0.1"
                disabled={isFinalized}
                placeholder="170"
                value={vitals.heightCm}
                onChange={(e) => {
                  setVitals((v) => ({ ...v, heightCm: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. CONSULTA CLÍNICA + SOAP */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Registro de Consulta Clínica y SOAP</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label className="text-xs">Motivo de consulta *</Label>
              <Input
                disabled={isFinalized}
                value={fields.chiefComplaint}
                onChange={(e) => {
                  setFields((f) => ({ ...f, chiefComplaint: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Tiempo de enfermedad</Label>
              <Input
                disabled={isFinalized}
                placeholder="Ej. 3 días"
                value={fields.illnessDuration}
                onChange={(e) => {
                  setFields((f) => ({ ...f, illnessDuration: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <Label className="text-xs">Anamnesis</Label>
              <Textarea
                rows={3}
                disabled={isFinalized}
                value={fields.anamnesis}
                onChange={(e) => {
                  setFields((f) => ({ ...f, anamnesis: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Examen físico</Label>
              <Textarea
                rows={3}
                disabled={isFinalized}
                value={fields.physicalExam}
                onChange={(e) => {
                  setFields((f) => ({ ...f, physicalExam: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Evaluación clínica</Label>
              <Textarea
                rows={2}
                disabled={isFinalized}
                value={fields.assessment}
                onChange={(e) => {
                  setFields((f) => ({ ...f, assessment: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Plan terapéutico / diagnóstico</Label>
              <Textarea
                rows={2}
                disabled={isFinalized}
                value={fields.clinicalPlan}
                onChange={(e) => {
                  setFields((f) => ({ ...f, clinicalPlan: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          <div>
            <Label className="text-xs">Evolución</Label>
            <Textarea
              rows={2}
              disabled={isFinalized}
              value={fields.evolution}
              onChange={(e) => {
                setFields((f) => ({ ...f, evolution: e.target.value }));
                setIsDirty(true);
              }}
            />
          </div>

          {/* Bloque SOAP */}
          <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Nota Estructurada SOAP
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              <div>
                <Label className="text-xs">S — Subjetivo</Label>
                <Textarea
                  rows={2}
                  disabled={isFinalized}
                  value={fields.soapSubjective}
                  onChange={(e) => {
                    setFields((f) => ({ ...f, soapSubjective: e.target.value }));
                    setIsDirty(true);
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">O — Objetivo</Label>
                <Textarea
                  rows={2}
                  disabled={isFinalized}
                  value={fields.soapObjective}
                  onChange={(e) => {
                    setFields((f) => ({ ...f, soapObjective: e.target.value }));
                    setIsDirty(true);
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">A — Evaluación</Label>
                <Textarea
                  rows={2}
                  disabled={isFinalized}
                  value={fields.soapAssessment}
                  onChange={(e) => {
                    setFields((f) => ({ ...f, soapAssessment: e.target.value }));
                    setIsDirty(true);
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">P — Plan</Label>
                <Textarea
                  rows={2}
                  disabled={isFinalized}
                  value={fields.soapPlan}
                  onChange={(e) => {
                    setFields((f) => ({ ...f, soapPlan: e.target.value }));
                    setIsDirty(true);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label className="text-xs">Recomendaciones / Indicaciones al paciente</Label>
              <Input
                disabled={isFinalized}
                value={fields.recommendations}
                onChange={(e) => {
                  setFields((f) => ({ ...f, recommendations: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Próximo control</Label>
              <Input
                type="date"
                disabled={isFinalized}
                value={fields.nextControlDate}
                onChange={(e) => {
                  setFields((f) => ({ ...f, nextControlDate: e.target.value }));
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          {/* Notas de evolución cronológicas */}
          {!isFinalized ? (
            <form onSubmit={(e) => void handleAddEvolutionNote(e)} className="flex gap-2 pt-1">
              <Input
                placeholder="Agregar nota de evolución con fecha y autor..."
                value={newEvolutionNote}
                onChange={(e) => setNewEvolutionNote(e.target.value)}
              />
              <Button type="submit" size="sm" variant="outline" disabled={busy}>
                <Plus className="h-3.5 w-3.5" />
                Nota
              </Button>
            </form>
          ) : null}

          {consultation.evolutionNotes.length > 0 ? (
            <ul className="space-y-1.5 text-xs">
              {consultation.evolutionNotes.map((n) => (
                <li key={n.id} className="rounded border border-border bg-muted/30 px-2.5 py-1.5">
                  <p className="text-foreground">{n.content}</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {n.author?.fullName ?? '-'} ·{' '}
                    {new Date(n.createdAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      {/* 3. DIAGNÓSTICOS CIE-10 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Diagnósticos (CIE-10)</CardTitle>
          <CardDescription>
            Busque en el catálogo CIE-10 importado por código o descripción y clasifique como
            Presuntivo, Definitivo o Repetitivo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!isFinalized ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  placeholder="Buscar CIE-10 por código (I10) o descripción..."
                  value={cieQuery}
                  onChange={(e) => setCieQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchCie10();
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleSearchCie10()}
                >
                  <Search className="h-4 w-4" />
                  Buscar CIE-10
                </Button>
              </div>
              {cieResults.length > 0 ? (
                <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                  {cieResults.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-muted"
                    >
                      <span>
                        <strong className="font-mono text-primary">{item.code}</strong> —{' '}
                        {item.description}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 text-[11px]"
                        onClick={() => addDiagnosisFromCatalog(item)}
                      >
                        Agregar
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {diagnoses.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Sin diagnósticos registrados aún (se requiere al menos 1 diagnóstico CIE-10 para
              finalizar).
            </p>
          ) : (
            <div className="space-y-2">
              {diagnoses.map((d, idx) => (
                <div
                  key={d.cie10Id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 p-2.5 text-xs"
                >
                  <div className="min-w-[200px] flex-1">
                    <span className="font-mono font-bold text-primary">{d.code}</span>{' '}
                    <span className="font-medium text-foreground">{d.description}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      disabled={isFinalized}
                      className="h-8 w-32 text-xs"
                      value={d.diagnosisType}
                      onChange={(e) => {
                        const val = e.target.value as 'PRESUNTIVO' | 'DEFINITIVO' | 'REPETITIVO';
                        setDiagnoses((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, diagnosisType: val } : row)),
                        );
                        setIsDirty(true);
                      }}
                    >
                      <option value="PRESUNTIVO">Presuntivo</option>
                      <option value="DEFINITIVO">Definitivo</option>
                      <option value="REPETITIVO">Repetitivo</option>
                    </Select>
                    <label className="flex items-center gap-1 text-[11px]">
                      <input
                        type="radio"
                        name="primaryDiag"
                        disabled={isFinalized}
                        checked={d.isPrimary}
                        onChange={() => {
                          setDiagnoses((prev) =>
                            prev.map((row, i) => ({ ...row, isPrimary: i === idx })),
                          );
                          setIsDirty(true);
                        }}
                      />
                      Principal
                    </label>
                    {!isFinalized ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-rose-600"
                        onClick={() => {
                          setDiagnoses((prev) => prev.filter((_, i) => i !== idx));
                          setIsDirty(true);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. RECETAS MÉDICAS Y GENERACIÓN PDF */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-base">
            <Pill className="h-4 w-4 text-primary" />
            Recetas Médicas y PDF Profesional
          </CardTitle>
          <CardDescription>
            Cada receta conserva una copia inmutable de los datos del medicamento al momento de
            emitirse.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Recetas ya emitidas */}
          {consultation.prescriptions.length > 0 ? (
            <div className="space-y-2">
              {consultation.prescriptions.map((rx) => (
                <div
                  key={rx.id}
                  className="rounded-md border border-emerald-300 bg-emerald-50/40 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-foreground">{rx.prescriptionNumber}</strong> ·{' '}
                      {rx.items.length} medicamento(s) · Emitida{' '}
                      {new Date(rx.issuedAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void onOpenPrescriptionPdf(rx.id)}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Ver / Descargar PDF
                    </Button>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {rx.items.map((it) => (
                      <li key={it.id} className="text-foreground">
                        • <strong>{it.medicationNameSnapshot}</strong>{' '}
                        {it.concentrationSnapshot ?? ''} ({it.pharmaceuticalFormSnapshot ?? ''}
                        {it.presentationSnapshot ? ` · ${it.presentationSnapshot}` : ''}) —{' '}
                        {it.dose}, {it.frequency}, {it.duration}, {it.administrationRoute} · Cant:{' '}
                        {it.totalQuantity} {it.quantityUnit}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}

          {/* Buscador de medicamentos + constructor de nueva receta */}
          <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold">Emitir nueva receta</p>
            <div className="flex gap-2">
              <Input
                placeholder="Buscar medicamento en catálogo importado..."
                value={medQuery}
                onChange={(e) => setMedQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearchMeds();
                  }
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void handleSearchMeds()}
              >
                <Search className="h-4 w-4" />
                Buscar
              </Button>
            </div>

            {medResults.length > 0 ? (
              <ul className="max-h-36 divide-y divide-border overflow-y-auto rounded-md border border-border bg-card text-xs">
                {medResults.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-muted"
                  >
                    <div>
                      <strong>{m.genericName}</strong> {m.concentration} · {m.pharmaceuticalForm}
                      {m.presentation ? ` (${m.presentation})` : ''} · {m.administrationRoute}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px]"
                      onClick={() => addMedicationToRx(m)}
                    >
                      Agregar
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}

            {rxItems.length > 0 ? (
              <form onSubmit={(e) => void handleEmitPrescription(e)} className="space-y-3">
                {rxItems.map((it, idx) => (
                  <div
                    key={`${it.medicationId ?? 'manual'}-${idx}`}
                    className="space-y-2 rounded-md border border-border bg-card p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong>
                        {idx + 1}. {it.medicationName} {it.concentration} ({it.pharmaceuticalForm}
                        {it.presentation ? ` · ${it.presentation}` : ''})
                      </strong>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 text-rose-600"
                        onClick={() => setRxItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <Input
                        required
                        placeholder="Dosis (ej. 1 tab)"
                        value={it.dose}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, dose: e.target.value } : r)),
                          )
                        }
                      />
                      <Input
                        required
                        placeholder="Frecuencia (ej. c/12h)"
                        value={it.frequency}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, frequency: e.target.value } : r,
                            ),
                          )
                        }
                      />
                      <Input
                        required
                        placeholder="Duración (ej. 30 días)"
                        value={it.duration}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, duration: e.target.value } : r,
                            ),
                          )
                        }
                      />
                      <Input
                        required
                        placeholder="Vía (ej. Oral)"
                        value={it.administrationRoute}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, administrationRoute: e.target.value } : r,
                            ),
                          )
                        }
                      />
                      <Input
                        required
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="Cantidad"
                        value={it.totalQuantity}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, totalQuantity: e.target.value } : r,
                            ),
                          )
                        }
                      />
                      <Input
                        required
                        placeholder="Unidad (Tabletas)"
                        value={it.quantityUnit}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, quantityUnit: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </div>
                    <Input
                      placeholder="Indicaciones específicas del medicamento"
                      value={it.instructions}
                      onChange={(e) =>
                        setRxItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, instructions: e.target.value } : r,
                          ),
                        )
                      }
                    />
                  </div>
                ))}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <Label className="text-xs">Indicaciones generales de la receta</Label>
                    <Input
                      value={rxGeneralIndications}
                      onChange={(e) => setRxGeneralIndications(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Vigencia hasta</Label>
                    <Input
                      type="date"
                      value={rxValidUntil}
                      onChange={(e) => setRxValidUntil(e.target.value)}
                    />
                  </div>
                </div>

                <Button type="submit" size="sm" disabled={busy}>
                  <CheckCircle2 className="h-4 w-4" />
                  Emitir receta y generar PDF
                </Button>
              </form>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 4B. ÓRDENES DE LABORATORIO E IMÁGENES VINCULADAS A LA ATENCIÓN */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-base">
            <FlaskConical className="h-4 w-4 text-primary" />
            Órdenes Auxiliares (Laboratorio, Ecografía, Radiografía, Otros)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {consultation.ancillaryOrders && consultation.ancillaryOrders.length > 0 ? (
            <ul className="space-y-1.5">
              {consultation.ancillaryOrders.map((ord) => (
                <li
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-2"
                >
                  <div>
                    <strong className="text-foreground">{ord.orderNumber}</strong> ·{' '}
                    {ord.requestedStudyName}
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="outline">{ord.ancillaryTypeLabel}</Badge>
                    <Badge variant="secondary">{ord.trayStatus}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          <form
            onSubmit={(e) => void handleEmitAncillaryOrder(e)}
            className="grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/10 p-3 sm:grid-cols-4"
          >
            <Select value={orderType} onChange={(e) => setOrderType(e.target.value)}>
              <option value="LABORATORIO">Laboratorio</option>
              <option value="ECOGRAFIA">Ecografía</option>
              <option value="RADIOGRAFIA">Radiografía</option>
              <option value="OTROS">Otros</option>
            </Select>
            <Input
              className="sm:col-span-2"
              required
              placeholder="Estudio solicitado (ej. Hemograma completo, Eco abdominal)"
              value={orderStudyName}
              onChange={(e) => setOrderStudyName(e.target.value)}
            />
            <Select value={orderPriority} onChange={(e) => setOrderPriority(e.target.value)}>
              <option value="ROUTINE">Rutina</option>
              <option value="URGENT">Urgente</option>
              <option value="STAT">STAT</option>
            </Select>
            <Input
              className="sm:col-span-3"
              placeholder="Indicación clínica (opcional)"
              value={orderIndication}
              onChange={(e) => setOrderIndication(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={busy}>
              <Plus className="h-3.5 w-3.5" />
              Emitir orden
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 5. ADDENDAS Y RECTIFICACIONES (SOLO EN CONSULTAS FINALIZADAS) */}
      {isFinalized ? (
        <Card className="border-amber-300">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Addendas y Rectificaciones Auditadas (Inmutabilidad Clínica)
            </CardTitle>
            <CardDescription>
              El registro original firmado nunca se sobrescribe. Toda aclaración o rectificación se
              anexa con autor, fecha, motivo y respaldo del valor previo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {consultation.amendments.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {consultation.amendments.map((am) => (
                  <li
                    key={am.id}
                    className="rounded-md border border-amber-300 bg-amber-50/50 p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="warning">
                          {am.amendmentKind === 'RECTIFICATION' ? 'Rectificación' : 'Addenda'}
                        </Badge>
                        {am.targetSection ? (
                          <Badge variant="outline">{am.targetSection}</Badge>
                        ) : null}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {am.author?.fullName ?? '-'} ({am.author?.username ?? '-'}) ·{' '}
                        {new Date(am.signedAt).toLocaleString('es-PE', {
                          timeZone: 'America/Lima',
                        })}
                      </span>
                    </div>
                    {am.reason ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        <strong>Motivo:</strong> {am.reason}
                      </p>
                    ) : null}
                    <p className="mt-1 text-foreground">{am.content}</p>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <form
                onSubmit={(e) => void handleAddAddendum(e)}
                className="space-y-2 rounded-md border border-border p-3"
              >
                <p className="text-xs font-semibold">Registrar Addenda</p>
                <Input
                  placeholder="Motivo de la addenda (opcional)"
                  value={addendumReason}
                  onChange={(e) => setAddendumReason(e.target.value)}
                />
                <Textarea
                  rows={3}
                  required
                  placeholder="Texto complementario..."
                  value={addendumContent}
                  onChange={(e) => setAddendumContent(e.target.value)}
                />
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  Guardar Addenda
                </Button>
              </form>

              <form
                onSubmit={(e) => void handleAddRectification(e)}
                className="space-y-2 rounded-md border border-border p-3"
              >
                <p className="text-xs font-semibold">Registrar Rectificación Formal</p>
                <Select value={rectSection} onChange={(e) => setRectSection(e.target.value)}>
                  <option value="CHIEF_COMPLAINT">Motivo de consulta</option>
                  <option value="ANAMNESIS">Anamnesis</option>
                  <option value="PHYSICAL_EXAM">Examen físico</option>
                  <option value="ASSESSMENT">Evaluación</option>
                  <option value="CLINICAL_PLAN">Plan</option>
                  <option value="EVOLUTION">Evolución</option>
                  <option value="SOAP_SUBJECTIVE">SOAP Subjetivo</option>
                  <option value="SOAP_OBJECTIVE">SOAP Objetivo</option>
                  <option value="SOAP_ASSESSMENT">SOAP Evaluación</option>
                  <option value="SOAP_PLAN">SOAP Plan</option>
                  <option value="DIAGNOSES">Diagnósticos</option>
                  <option value="VITAL_SIGNS">Signos vitales</option>
                </Select>
                <Input
                  required
                  placeholder="Motivo obligatorio de rectificación *"
                  value={rectReason}
                  onChange={(e) => setRectReason(e.target.value)}
                />
                <Textarea
                  rows={2}
                  required
                  placeholder="Texto rectificado..."
                  value={rectContent}
                  onChange={(e) => setRectContent(e.target.value)}
                />
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  Guardar Rectificación
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
