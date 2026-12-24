'use client';

import * as React from 'react';
import {
  Activity,
  BookOpenCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  FlaskConical,
  Lock,
  Mic,
  MicOff,
  Pill,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  type Cie10Item,
  clinicalApi,
  type ClinicalProtocolItem,
  type ConsultationDetailRecord,
} from '@/lib/clinical-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { cn } from '@/lib/utils';
import {
  HospitalAncillaryOrderBuilder,
  type HospitalOrderSubmitPayload,
} from './HospitalAncillaryOrderBuilder';
import {
  DEFAULT_CONSENT_TEXT,
  type DraftRxItem,
  PrescriptionBuilderSection,
  type RxConsentState,
} from './PrescriptionBuilderSection';

interface ConsultationWorkspaceProps {
  consultation: ConsultationDetailRecord;
  patientSex?: string | null;
  patientAllergies?: string[];
  previousConsultations?: ConsultationDetailRecord[];
  onSelectConsultation?: (consultationId: string) => void;
  showHistorySidebar?: boolean;
  onToggleHistorySidebar?: () => void;
  showQueue?: boolean;
  queueCount?: number;
  onToggleQueue?: () => void;
  onReturnToQueue?: () => void;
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

type SoapFieldKey = 'soapSubjective' | 'soapObjective' | 'soapAssessment' | 'soapPlan';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PHYSICAL_EXAM_PRESETS: Array<{ label: string; group: string; text: string }> = [
  {
    label: 'Estado general normal',
    group: 'general',
    text: 'Estado general: paciente despierto, LOTEP, afebril, normohidratado.',
  },
  {
    label: 'Orofaringe normal',
    group: 'orofaringe',
    text: 'Orofaringe: mucosa rosada, amígdalas eutróficas sin exudados.',
  },
  {
    label: 'Orofaringe congestiva',
    group: 'orofaringe',
    text: 'Orofaringe: congestiva/eritematosa, amígdalas hipertróficas.',
  },
  {
    label: 'Pulmones limpios',
    group: 'pulmones',
    text: 'Pulmones: murmullo vesicular pasa bien en ambos campos, sin ruidos agregados.',
  },
  {
    label: 'Sibilantes / roncus',
    group: 'pulmones',
    text: 'Pulmones: presencia de sibilantes y/o roncus diseminados.',
  },
  {
    label: 'Abdomen normal',
    group: 'abdomen',
    text: 'Abdomen: blando, depresible, no doloroso a la palpación, RHA (+).',
  },
];

const STANDARD_WARNING_SIGNS =
  'Signos de alarma: acudir de inmediato por emergencia ante fiebre persistente >38.5 °C, dificultad para respirar, dolor intenso o empeoramiento general.';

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
  return (w / (hm * hm)).toFixed(1);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ConsultationWorkspace({
  consultation,
  patientSex,
  patientAllergies,
  previousConsultations = [],
  onSelectConsultation,
  showHistorySidebar = false,
  onToggleHistorySidebar,
  showQueue = false,
  queueCount = 0,
  onToggleQueue,
  onReturnToQueue,
  onUpdated,
  onOpenPrescriptionPdf,
}: ConsultationWorkspaceProps): React.JSX.Element {
  const isFinalized = consultation.isFinalized;
  const storageKey = `clinica_hce_draft_${consultation.id}`;

  const resolvedSex = patientSex ?? consultation.patient.biologicalSex;
  const resolvedAllergies = React.useMemo(
    () =>
      patientAllergies ??
      (consultation.patient.highlightedAllergies ?? []).map((a) => a.allergenName),
    [patientAllergies, consultation.patient.highlightedAllergies],
  );

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [isDirty, setIsDirty] = React.useState(false);

  // Visor modal de resultados de Laboratorio (evita bloqueo de popups y no satura la hoja clínica)
  const [liveOrders, setLiveOrders] = React.useState(consultation.ancillaryOrders ?? []);
  const [refreshingLab, setRefreshingLab] = React.useState(false);
  const [labViewerOpen, setLabViewerOpen] = React.useState(false);
  const [labPreview, setLabPreview] = React.useState<{
    docId: string;
    title: string;
    filename: string;
    mimeType: string;
    url: string | null;
    loading: boolean;
    error: string | null;
  } | null>(null);

  React.useEffect(() => {
    setLiveOrders(consultation.ancillaryOrders ?? []);
  }, [consultation.ancillaryOrders]);

  React.useEffect(() => {
    return () => {
      if (labPreview?.url) URL.revokeObjectURL(labPreview.url);
    };
  }, [labPreview?.url]);

  const allLabDocs = React.useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      originalFilename: string;
      mimeType: string;
      orderNumber: string;
    }> = [];
    const seen = new Set<string>();
    for (const ord of liveOrders) {
      const docs = [
        ...(ord.attachments ?? []),
        ...(ord.results ?? []).flatMap((r) => r.attachments ?? []),
      ];
      for (const d of docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        list.push({
          id: d.id,
          title: d.title,
          originalFilename: d.originalFilename,
          mimeType: d.mimeType,
          orderNumber: ord.orderNumber,
        });
      }
    }
    return list;
  }, [liveOrders]);

  async function refreshLabOrders(): Promise<void> {
    setRefreshingLab(true);
    const res = await clinicalApi.getConsultation(consultation.id);
    setRefreshingLab(false);
    if (res.ok && res.data) {
      setLiveOrders(res.data.ancillaryOrders ?? []);
    }
  }

  async function openLabDocumentModal(doc: {
    id: string;
    title: string;
    originalFilename: string;
    mimeType: string;
  }): Promise<void> {
    setLabViewerOpen(true);
    setLabPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return {
        docId: doc.id,
        title: doc.title,
        filename: doc.originalFilename,
        mimeType: doc.mimeType,
        url: null,
        loading: true,
        error: null,
      };
    });

    const res = await clinicalApi.downloadDocument(doc.id);
    if (!res.ok || !res.data) {
      setLabPreview((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: res.error ?? 'No se pudo cargar el archivo de resultados',
            }
          : null,
      );
      return;
    }

    const blobUrl = URL.createObjectURL(res.data);
    setLabPreview((prev) =>
      prev
        ? {
            ...prev,
            mimeType: res.data!.type || prev.mimeType,
            url: blobUrl,
            loading: false,
            error: null,
          }
        : null,
    );
  }

  // Panel inferior (Receta DCI vs Lab/Imágenes)
  const [rightTab, setRightTab] = React.useState<'rx' | 'orders'>('rx');
  const [showVitalsEditor, setShowVitalsEditor] = React.useState(false);
  const [showClassicFields, setShowClassicFields] = React.useState(false);
  const [activeSoapField, setActiveSoapField] = React.useState<SoapFieldKey>('soapSubjective');

  // Dictado por voz (Web Speech API es-PE)
  const [dictating, setDictating] = React.useState(false);
  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);

  // Clinical & SOAP fields (inicializa SOAP desde campos clásicos si es una consulta antigua)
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
    soapSubjective: consultation.soap.subjective ?? consultation.anamnesis ?? '',
    soapObjective: consultation.soap.objective ?? consultation.physicalExam ?? '',
    soapAssessment: consultation.soap.assessment ?? consultation.assessment ?? '',
    soapPlan: consultation.soap.plan ?? consultation.clinicalPlan ?? '',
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
  const debouncedCieQuery = useDebouncedValue(cieQuery, 220);
  const [cieResults, setCieResults] = React.useState<Cie10Item[]>([]);
  const [cieLoading, setCieLoading] = React.useState(false);

  // Base de conocimientos (autocompletado desde Motivo de consulta)
  const debouncedChief = useDebouncedValue(fields.chiefComplaint, 250);
  const [protocolSuggestions, setProtocolSuggestions] = React.useState<ClinicalProtocolItem[]>([]);
  const [protocolLoading, setProtocolLoading] = React.useState(false);
  const [appliedProtocol, setAppliedProtocol] = React.useState<ClinicalProtocolItem | null>(null);
  const [showProtocolPicker, setShowProtocolPicker] = React.useState(false);

  // Evolution note (during IN_PROGRESS)
  const [newEvolutionNote, setNewEvolutionNote] = React.useState('');

  // Amendments (after SIGNED_CLOSED)
  const [addendumContent, setAddendumContent] = React.useState('');
  const [addendumReason, setAddendumReason] = React.useState('');
  const [rectSection, setRectSection] = React.useState('SOAP_SUBJECTIVE');
  const [rectReason, setRectReason] = React.useState('');
  const [rectContent, setRectContent] = React.useState('');

  // Prescription builder + vigencia DIGEMID por defecto (+15 días) + conformidad NTS 139
  const [rxValidUntil, setRxValidUntil] = React.useState(() => addDaysIso(15));
  const [rxGeneralIndications, setRxGeneralIndications] = React.useState('');
  const [rxItems, setRxItems] = React.useState<DraftRxItem[]>([]);
  const [rxConsent, setRxConsent] = React.useState<RxConsentState>(() => ({
    acknowledged: true,
    givenBy: 'PATIENT',
    signerName: consultation.patient.fullName,
    signerDocument: '',
    signerRelation: '',
    text: DEFAULT_CONSENT_TEXT,
    checklist: {
      explainedDiagnosis: true,
      explainedMedications: true,
      explainedWarningSigns: true,
      answeredQuestions: true,
    },
  }));

  // Búsqueda en vivo de protocolos clínicos mientras se escribe el motivo de consulta
  React.useEffect(() => {
    if (isFinalized) return;
    const q = debouncedChief.trim();
    if (q.length < 2 && !showProtocolPicker) return;
    let active = true;
    void (async () => {
      setProtocolLoading(true);
      const res = await clinicalApi.searchProtocols(q, 8);
      if (!active) return;
      setProtocolLoading(false);
      if (res.ok && res.data) {
        setProtocolSuggestions(res.data.items);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedChief, isFinalized, showProtocolPicker]);

  const visibleProtocols =
    debouncedChief.trim().length >= 2 || showProtocolPicker ? protocolSuggestions : [];

  // Búsqueda en vivo de CIE-10 mientras se escribe
  React.useEffect(() => {
    if (isFinalized) return;
    const q = debouncedCieQuery.trim();
    if (!q) return;
    let active = true;
    void (async () => {
      setCieLoading(true);
      const res = await clinicalApi.searchCie10(q, 15);
      if (!active) return;
      setCieLoading(false);
      if (res.ok && res.data) {
        setCieResults(res.data.items);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedCieQuery, isFinalized]);

  const visibleCieResults = cieQuery.trim() ? cieResults : [];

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

  // Stop voice recognition on unmount
  React.useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const liveBmi = computeLiveBmi(vitals.weightKg, vitals.heightCm);

  const buildDraftPayload = React.useCallback((): Record<string, unknown> => {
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

    // Sincronización transparente SOAP -> campos clásicos para mantener compatibilidad con reportes/PDF
    const effAnamnesis = fields.anamnesis.trim() || fields.soapSubjective.trim() || null;
    const effPhysical = fields.physicalExam.trim() || fields.soapObjective.trim() || null;
    const effAssessment = fields.assessment.trim() || fields.soapAssessment.trim() || null;
    const effPlan = fields.clinicalPlan.trim() || fields.soapPlan.trim() || null;

    return {
      chiefComplaint: fields.chiefComplaint,
      illnessDuration: fields.illnessDuration || null,
      anamnesis: effAnamnesis,
      physicalExam: effPhysical,
      assessment: effAssessment,
      clinicalPlan: effPlan,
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
  }, [consultation.version, diagnoses, fields, vitals]);

  const handleSaveDraft = React.useCallback(async (): Promise<void> => {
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
    setNotice(`Borrador guardado (v${res.data.version})`);
    onUpdated(res.data);
  }, [buildDraftPayload, consultation.id, onUpdated, storageKey]);

  // Atajos de teclado: Ctrl+S guardar borrador, Alt+R receta, Alt+L laboratorio/imágenes
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (!isFinalized && !busy) {
          e.preventDefault();
          void handleSaveDraft();
        }
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRightTab('rx');
      } else if (e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setRightTab('orders');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, handleSaveDraft, isFinalized]);

  function toggleVoiceDictation(targetField: SoapFieldKey = activeSoapField): void {
    if (isFinalized) return;
    setActiveSoapField(targetField);

    if (dictating) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        'Tu navegador no soporta dictado por voz. Usa Google Chrome o Microsoft Edge en HTTPS.',
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'es-PE';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        const transcript = last?.[0]?.transcript?.trim();
        if (!transcript) return;
        setFields((prev) => ({
          ...prev,
          [targetField]: prev[targetField]
            ? `${prev[targetField].trim()} ${transcript}`
            : transcript,
        }));
        setIsDirty(true);
        setNotice('Texto dictado agregado correctamente.');
      };
      recognition.onerror = (ev) => {
        setDictating(false);
        const code = ev?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError(
            'Permiso de micrófono denegado. Haz clic en el candado junto a la dirección web y permite el micrófono.',
          );
        } else if (code === 'audio-capture') {
          setError('No se detectó ningún micrófono conectado en este equipo.');
        } else if (code === 'no-speech') {
          setError('No se escuchó voz. Haz clic en Dictar y habla cerca del micrófono.');
        } else if (code === 'network') {
          setError(
            'El servicio de dictado del navegador no respondió (requiere Chrome/Edge con conexión estable).',
          );
        } else {
          setError('No se pudo activar el dictado por voz en este navegador.');
        }
      };
      recognition.onend = () => setDictating(false);

      recognitionRef.current = recognition;
      setError(null);
      setNotice('Escuchando... hable ahora cerca del micrófono.');
      setDictating(true);
      recognition.start();
    } catch {
      setDictating(false);
      setError('No se pudo iniciar el micrófono. Verifique permisos del navegador.');
    }
  }

  async function handleFinalize(): Promise<void> {
    const confirmed = window.confirm(
      'Al finalizar y firmar la atención, los campos clínicos quedarán inmutables (NTS 139-MINSA) y solo podrán añadirse addendas o rectificaciones auditadas. ¿Desea continuar?',
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setNotice(null);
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

  function applyClinicalProtocol(proto: ClinicalProtocolItem, replaceExisting = false): void {
    const nextDate = proto.nextControlDays ? addDaysIso(proto.nextControlDays) : '';
    const fullRecs = [
      proto.recommendations,
      proto.warningSigns ? `Signos de alarma: ${proto.warningSigns}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    setFields((f) => {
      const merge = (cur: string, sug: string | null | undefined) => {
        const cleanSug = (sug ?? '').trim();
        if (!cleanSug) return cur;
        if (replaceExisting || !cur.trim()) return cleanSug;
        if (cur.includes(cleanSug)) return cur;
        return `${cur.trim()}\n${cleanSug}`;
      };
      return {
        ...f,
        chiefComplaint: f.chiefComplaint.trim() ? f.chiefComplaint : proto.chiefComplaintText,
        illnessDuration:
          replaceExisting || !f.illnessDuration.trim()
            ? (proto.illnessDuration ?? f.illnessDuration)
            : f.illnessDuration,
        anamnesis: merge(f.anamnesis, proto.anamnesis),
        physicalExam: merge(f.physicalExam, proto.physicalExam),
        assessment: merge(f.assessment, proto.assessment),
        clinicalPlan: merge(f.clinicalPlan, proto.clinicalPlan),
        recommendations: merge(f.recommendations, fullRecs),
        nextControlDate:
          replaceExisting || !f.nextControlDate.trim() ? nextDate || f.nextControlDate : f.nextControlDate,
        soapSubjective: merge(f.soapSubjective, proto.anamnesis),
        soapObjective: merge(f.soapObjective, proto.physicalExam),
        soapAssessment: merge(f.soapAssessment, proto.assessment),
        soapPlan: merge(f.soapPlan, proto.clinicalPlan),
      };
    });

    if (proto.suggestedDiagnoses.length > 0) {
      setDiagnoses((prev) => {
        const next = [...prev];
        for (const sug of proto.suggestedDiagnoses) {
          if (next.some((d) => d.cie10Id === sug.cie10Id)) continue;
          const mappedType =
            sug.diagnosisType === 'DEFINITIVO' || sug.diagnosisType === 'REPETITIVO'
              ? sug.diagnosisType
              : 'PRESUNTIVO';
          next.push({
            cie10Id: sug.cie10Id,
            code: sug.code,
            description: sug.description,
            diagnosisType: mappedType,
            isPrimary:
              next.length === 0 ? true : Boolean(sug.isPrimary) && !next.some((x) => x.isPrimary),
            clinicalNotes: '',
          });
        }
        return next;
      });
    }

    if (!rxGeneralIndications.trim() && fullRecs) {
      setRxGeneralIndications(fullRecs);
    }

    setAppliedProtocol(proto);
    setShowProtocolPicker(false);
    setIsDirty(true);
    setNotice(
      `Protocolo "${proto.name}" aplicado (${proto.suggestedDiagnoses.length} CIE-10 y plantilla SOAP). Ajuste según su paciente.`,
    );
    void clinicalApi.markProtocolUsed(proto.id);
  }

  async function handleSaveAndSendToLab(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await clinicalApi.saveConsultationDraft(consultation.id, buildDraftPayload());
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo guardar el borrador antes de volver a la cola');
      return;
    }
    setIsDirty(false);
    onUpdated(res.data);
    if (onReturnToQueue) {
      onReturnToQueue();
    }
  }

  async function handleSaveAsProtocol(): Promise<void> {
    if (!fields.chiefComplaint.trim()) {
      setError('Ingrese un motivo de consulta antes de guardar como protocolo.');
      return;
    }
    const name = window.prompt(
      'Nombre para guardar este protocolo reutilizable en la base de conocimientos:',
      fields.chiefComplaint.trim().slice(0, 80),
    );
    if (!name || !name.trim()) return;
    setBusy(true);
    setError(null);
    const res = await clinicalApi.createProtocol({
      name: name.trim(),
      chiefComplaintText: fields.chiefComplaint.trim(),
      illnessDuration: fields.illnessDuration || undefined,
      anamnesis: fields.soapSubjective || fields.anamnesis || undefined,
      physicalExam: fields.soapObjective || fields.physicalExam || undefined,
      assessment: fields.soapAssessment || fields.assessment || undefined,
      clinicalPlan: fields.soapPlan || fields.clinicalPlan || undefined,
      recommendations: fields.recommendations || undefined,
      suggestedDiagnoses: diagnoses.map((d) => ({
        code: d.code,
        diagnosisType: d.diagnosisType,
        isPrimary: d.isPrimary,
      })),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo guardar el protocolo');
      return;
    }
    setNotice(`Protocolo "${name.trim()}" guardado en la base de conocimientos.`);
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
    setCieQuery('');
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
      consentAcknowledged: rxConsent.acknowledged,
      consentText: rxConsent.text.trim() || DEFAULT_CONSENT_TEXT,
      consentChecklist: rxConsent.checklist,
      consentGivenBy: rxConsent.givenBy,
      ...(rxConsent.signerName.trim() ? { consentSignerName: rxConsent.signerName.trim() } : {}),
      ...(rxConsent.signerDocument.trim()
        ? { consentSignerDocument: rxConsent.signerDocument.trim() }
        : {}),
      ...(rxConsent.signerRelation.trim()
        ? { consentSignerRelation: rxConsent.signerRelation.trim() }
        : {}),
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
    setNotice(`Receta ${res.data.prescriptionNumber} emitida con PDF listo.`);
    const refreshed = await clinicalApi.getConsultation(consultation.id);
    if (refreshed.ok && refreshed.data) {
      onUpdated(refreshed.data);
    }
  }

  async function handleEmitHospitalOrder(payload: HospitalOrderSubmitPayload): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const primaryCie = diagnoses.find((d) => d.isPrimary) ?? diagnoses[0];
    const res = await clinicalApi.createAncillaryOrder({
      patientId: consultation.patient.id,
      consultationId: consultation.id,
      ancillaryType: payload.ancillaryType,
      priority: payload.priority,
      studyIds: payload.studyIds,
      customStudies: payload.customStudies,
      ...(payload.clinicalIndication ? { clinicalIndication: payload.clinicalIndication } : {}),
      ...(payload.observations ? { observations: payload.observations } : {}),
      requestDetails: payload.requestDetails,
      ...(primaryCie ? { cie10Id: primaryCie.cie10Id } : {}),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo emitir la orden auxiliar');
      return false;
    }
    setNotice(`Orden ${res.data.orderNumber} (${res.data.ancillaryTypeLabel}) enviada a bandeja.`);
    const refreshed = await clinicalApi.getConsultation(consultation.id);
    if (refreshed.ok && refreshed.data) {
      onUpdated(refreshed.data);
    }
    return true;
  }

  // Semáforo clínico de signos vitales (adaptado a altitud de Cusco para SpO2)
  const sysNum = parseOptionalNumber(vitals.systolicBpMmhg);
  const diaNum = parseOptionalNumber(vitals.diastolicBpMmhg);
  const hrNum = parseOptionalNumber(vitals.heartRateBpm);
  const tempNum = parseOptionalNumber(vitals.temperatureCelsius);
  const spo2Num = parseOptionalNumber(vitals.oxygenSaturationPct);

  const bpAlert =
    (sysNum !== null && (sysNum >= 140 || sysNum < 90)) ||
    (diaNum !== null && (diaNum >= 90 || diaNum < 60));
  const hrAlert = hrNum !== null && (hrNum > 100 || hrNum < 60);
  const tempAlert = tempNum !== null && (tempNum >= 37.8 || tempNum < 35.5);
  const spo2Alert = spo2Num !== null && spo2Num < 90;

  const issuedOrdersCount = consultation.ancillaryOrders?.length ?? 0;
  const issuedRxCount = consultation.prescriptions.length;

  // Navegación entre atenciones pasadas estilo SGSS (< > por atención / fecha)
  const allAttentions = React.useMemo(() => {
    const map = new Map<string, ConsultationDetailRecord>();
    map.set(consultation.id, consultation);
    for (const prev of previousConsultations) {
      if (!map.has(prev.id)) map.set(prev.id, prev);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );
  }, [consultation, previousConsultations]);

  const currentAttentionIdx = allAttentions.findIndex((c) => c.id === consultation.id);
  const attentionNumber =
    currentAttentionIdx >= 0 ? allAttentions.length - currentAttentionIdx : 1;
  const hasOlderAttention =
    currentAttentionIdx >= 0 && currentAttentionIdx < allAttentions.length - 1;
  const hasNewerAttention = currentAttentionIdx > 0;

  const exactAgeLabel = `${consultation.patient.calculatedAge.years}a ${consultation.patient.calculatedAge.months}m ${consultation.patient.calculatedAge.days}d`;
  const auditStamp = `${consultation.doctor.fullName} · ${consultation.startedAt.slice(0, 16).replace('T', ' ')}`;
  const sexDisplay =
    resolvedSex === 'FEMALE'
      ? 'Femenino'
      : resolvedSex === 'MALE'
        ? 'Masculino'
        : (resolvedSex ?? '—');

  function togglePhysicalExamPreset(preset: (typeof PHYSICAL_EXAM_PRESETS)[number]): void {
    setFields((prev) => {
      const currentLines = prev.soapObjective
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const alreadyPresent = currentLines.includes(preset.text);

      // Si ya estaba, lo quita (toggle); si no, reemplaza cualquier otra opción del mismo grupo sin duplicar
      const sameGroupTexts = new Set(
        PHYSICAL_EXAM_PRESETS.filter((p) => p.group === preset.group).map((p) => p.text),
      );
      const filtered = currentLines.filter((l) => !sameGroupTexts.has(l));
      const nextLines = alreadyPresent ? filtered : [...filtered, preset.text];
      return { ...prev, soapObjective: nextLines.join('\n') };
    });
    setIsDirty(true);
  }

  function toggleStandardWarningSigns(): void {
    setFields((prev) => {
      const current = prev.recommendations.trim();
      if (current.includes(STANDARD_WARNING_SIGNS)) {
        const cleaned = current
          .replace(STANDARD_WARNING_SIGNS, '')
          .replace(/\n{2,}/g, '\n')
          .trim();
        return { ...prev, recommendations: cleaned };
      }
      return {
        ...prev,
        recommendations: current ? `${current}\n${STANDARD_WARNING_SIGNS}` : STANDARD_WARNING_SIGNS,
      };
    });
    setIsDirty(true);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-3.5">
      {/* 1. CABECERA SGSS DE IDENTIFICACIÓN DEL PACIENTE Y ACTO MÉDICO */}
      <div className="overflow-hidden rounded-xl border border-[#138092]/35 bg-white shadow-sm">
        {/* Barra superior turquesa estilo SGSS */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#138092] px-4 py-2 text-white">
          <div className="flex flex-wrap items-center gap-2">
            {onToggleQueue ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 bg-white/15 px-2 text-xs text-white hover:bg-white/25"
                onClick={onToggleQueue}
              >
                <Users className="h-3.5 w-3.5" />
                {showQueue ? 'Ocultar cola' : `Cola (${queueCount})`}
              </Button>
            ) : null}
            <span className="font-mono text-xs font-bold tracking-wide">
              ACTO DE SALUD: {consultation.consultationCode}
            </span>
            {isFinalized ? (
              <Badge className="bg-emerald-600 text-[10px] text-white">
                <Lock className="mr-1 h-3 w-3" />
                Firmada
              </Badge>
            ) : (
              <Badge className="bg-amber-400 text-[10px] text-slate-950">En atención</Badge>
            )}
            {isDirty && !isFinalized ? (
              <span className="rounded bg-amber-300/25 px-1.5 py-0.5 text-[10px] font-semibold">
                Cambios sin guardar
              </span>
            ) : null}
          </div>

          <span className="hidden font-mono text-[11px] text-white/90 md:inline">
            Auditoría: {auditStamp}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleHistorySidebar ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 bg-white/15 px-2 text-xs text-white hover:bg-white/25"
                onClick={onToggleHistorySidebar}
              >
                {showHistorySidebar ? 'Ocultar antecedentes' : 'Antecedentes'}
              </Button>
            ) : null}
            {!isFinalized ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 bg-white text-xs font-semibold text-[#163F73] hover:bg-slate-100"
                  disabled={busy}
                  onClick={() => void handleSaveDraft()}
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 bg-[#163F73] text-xs font-semibold text-white hover:bg-[#0E2C52]"
                  disabled={busy}
                  onClick={() => void handleFinalize()}
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Finalizar y Firmar
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {/* Cuerpo 2 columnas: Identificación del paciente + datos clínicos ambulatorios */}
        <div className="grid gap-3 p-4 text-xs md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">Paciente:</span>
              <span className="text-sm font-bold text-[#142638]">
                {consultation.patient.fullName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                  Doc. Identidad:
                </span>
                <span className="font-mono font-semibold">
                  {consultation.patient.primaryIdentifier
                    ? `${consultation.patient.primaryIdentifier.identifierType} ${consultation.patient.primaryIdentifier.identifierNumber}`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-muted-foreground">Sexo: </span>
                <span className="font-semibold">{sexDisplay}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                  Fecha / Edad:
                </span>
                <span>
                  {consultation.appointment.date} · <strong>{exactAgeLabel}</strong>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">Alergias:</span>
              {resolvedAllergies.length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5 font-bold text-red-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {resolvedAllergies.join(', ')}
                </span>
              ) : (
                <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                  Sin alergias registradas
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-border pt-2 md:border-l md:border-t-0 md:pl-4 md:pt-0">
            <div className="flex items-center gap-2">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                Nro. Historia:
              </span>
              <Badge variant="default" className="font-mono text-xs">
                {consultation.patient.medicalRecordNumber}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                Servicio / Esp.:
              </span>
              <span className="font-semibold text-[#138092]">{consultation.specialty.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                Profesional:
              </span>
              <span>
                Dr(a). <strong>{consultation.doctor.fullName}</strong> ·{' '}
                {consultation.doctor.professionalLicenseType} {consultation.doctor.cmpNumber}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="w-28 shrink-0 font-semibold text-muted-foreground">
                Atención:
              </span>
              <span>Consulta Ambulatoria ({consultation.appointment.startTime} hrs)</span>
              {consultation.prescriptions[0] ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="ml-auto h-6 px-2 text-[11px]"
                  onClick={() => void onOpenPrescriptionPdf(consultation.prescriptions[0]!.id)}
                >
                  <Download className="mr-1 h-3 w-3" />
                  Imprimir Receta PDF
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {/* 2. BARRA DE NAVEGACIÓN ENTRE ATENCIONES (< > N° Atención + Fecha) */}
        {allAttentions.length > 0 && onSelectConsultation ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-[#F7FAFC] px-4 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#163F73]">Atención N°:</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 w-7 rounded-full p-0"
                disabled={!hasOlderAttention}
                title="Atención anterior"
                onClick={() => {
                  if (hasOlderAttention) {
                    onSelectConsultation(allAttentions[currentAttentionIdx + 1]!.id);
                  }
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="rounded border border-border bg-white px-2.5 py-0.5 font-mono font-bold text-[#163F73]">
                {attentionNumber} / {allAttentions.length}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 w-7 rounded-full p-0"
                disabled={!hasNewerAttention}
                title="Atención siguiente"
                onClick={() => {
                  if (hasNewerAttention) {
                    onSelectConsultation(allAttentions[currentAttentionIdx - 1]!.id);
                  }
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-muted-foreground">Historial por fecha:</span>
              <Select
                className="h-7 w-64 bg-white text-xs"
                value={consultation.id}
                onChange={(e) => onSelectConsultation(e.target.value)}
              >
                {allAttentions.map((att, idx) => (
                  <option key={att.id} value={att.id}>
                    #{allAttentions.length - idx} · {att.startedAt.slice(0, 10)} —{' '}
                    {att.specialty.name} ({att.isFinalized ? 'Firmada' : 'Actual'})
                  </option>
                ))}
              </Select>
            </div>
          </div>
        ) : null}

        {error || notice ? (
          <div className="border-t border-border p-3 space-y-1.5">
            {error ? <Alert variant="error">{error}</Alert> : null}
            {notice ? <Alert variant="success">{notice}</Alert> : null}
          </div>
        ) : null}

        {/* BANNER COMPACTO DE RESULTADOS DE LABORATORIO (SIEMPRE PERMITE ABRIR LA VENTANA DE RESULTADOS) */}
        {liveOrders.length > 0 ? (() => {
          const hasCompletedOrder = liveOrders.some((o) => o.trayStatus === 'COMPLETADA');
          const isReady = allLabDocs.length > 0 || hasCompletedOrder;
          return (
            <div
              className={cn(
                'border-t px-4 py-2.5',
                isReady
                  ? 'border-emerald-300 bg-emerald-50/90'
                  : 'border-amber-200 bg-amber-50/70',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={cn(
                    'flex items-center gap-2 text-xs font-bold',
                    isReady ? 'text-emerald-900' : 'text-amber-900',
                  )}
                >
                  <FlaskConical className="h-4 w-4" />
                  {allLabDocs.length > 0
                    ? `Resultados de Laboratorio listos (${allLabDocs.length} archivo${allLabDocs.length === 1 ? '' : 's'})`
                    : hasCompletedOrder
                      ? 'Laboratorio finalizado (sin archivos adjuntos aún)'
                      : `Esperando resultados de Laboratorio (${liveOrders.length} orden${liveOrders.length === 1 ? '' : 'es'})`}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    className={cn(
                      'h-7 text-xs text-white',
                      isReady
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-[#138092] hover:bg-[#0f6b7a]',
                    )}
                    onClick={() => {
                      setLabViewerOpen(true);
                      if (allLabDocs.length > 0) {
                        void openLabDocumentModal(allLabDocs[0]!);
                      } else {
                        setLabPreview(null);
                      }
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Ver estado / archivos de Lab
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 bg-white text-xs"
                    disabled={refreshingLab}
                    onClick={() => void refreshLabOrders()}
                  >
                    <RefreshCw className={cn('h-3 w-3', refreshingLab && 'animate-spin')} />
                    {refreshingLab ? 'Actualizando...' : 'Actualizar Lab'}
                  </Button>
                </div>
              </div>
            </div>
          );
        })() : null}
      </div>

      {/* CUERPO PRINCIPAL DE UNA SOLA COLUMNA (DE ARRIBA HACIA ABAJO, CERO SATURACIÓN) */}
      <div className="space-y-3.5">
        <div className="min-w-0 space-y-3.5">
          {/* 3. SIGNOS VITALES (PRECARGADOS DE TRIAJE, CON EXPANDIR/REDUCIR) */}
          <Card>
            <CardContent className="p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="flex items-center gap-1 font-bold text-[#163F73]">
                    <Activity className="h-3.5 w-3.5 text-[#138092]" />
                    Signos Vitales:
                  </span>
                  <Badge
                    variant="secondary"
                    className="cursor-pointer bg-[#EDF7F8] font-mono text-[11px] font-bold text-[#163F73]"
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    Peso {vitals.weightKg || '--'} kg
                  </Badge>
                  <Badge
                    variant="secondary"
                    className="cursor-pointer bg-[#EDF7F8] font-mono text-[11px] font-bold text-[#163F73]"
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    Talla {vitals.heightCm || '--'} cm
                  </Badge>
                  {liveBmi ? (
                    <Badge
                      variant="secondary"
                      className="cursor-pointer font-mono text-[11px]"
                      onClick={() => setShowVitalsEditor(true)}
                    >
                      IMC {liveBmi}
                    </Badge>
                  ) : null}
                  <Badge
                    variant="outline"
                    className={cn(
                      'cursor-pointer font-mono text-[11px]',
                      bpAlert && 'border-rose-400 bg-rose-50 text-rose-800',
                    )}
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    PA {vitals.systolicBpMmhg || '--'}/{vitals.diastolicBpMmhg || '--'}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      'cursor-pointer font-mono text-[11px]',
                      hrAlert && 'border-amber-400 bg-amber-50 text-amber-800',
                    )}
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    FC {vitals.heartRateBpm || '--'}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="cursor-pointer font-mono text-[11px]"
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    FR {vitals.respiratoryRateRpm || '--'}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      'cursor-pointer font-mono text-[11px]',
                      tempAlert && 'border-rose-400 bg-rose-50 text-rose-800',
                    )}
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    T° {vitals.temperatureCelsius || '--'}°C
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      'cursor-pointer font-mono text-[11px]',
                      spo2Alert && 'border-rose-400 bg-rose-50 text-rose-800',
                    )}
                    onClick={() => setShowVitalsEditor(true)}
                  >
                    SpO2 {vitals.oxygenSaturationPct || '--'}%
                  </Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-[#138092]"
                  onClick={() => setShowVitalsEditor((v) => !v)}
                >
                  {showVitalsEditor ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Reducir
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      {isFinalized ? 'Expandir' : 'Expandir / Editar'}
                    </>
                  )}
                </Button>
              </div>

              {showVitalsEditor ? (
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 sm:grid-cols-4">
                  <div>
                    <Label className="text-[11px]">PA Sist. (mmHg)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">PA Diast. (mmHg)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">FC (lpm)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">FR (rpm)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">Temp. (°C)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">SpO2 (%)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      className="h-8 text-xs"
                      disabled={isFinalized}
                      placeholder="95"
                      value={vitals.oxygenSaturationPct}
                      onChange={(e) => {
                        setVitals((v) => ({ ...v, oxygenSaturationPct: e.target.value }));
                        setIsDirty(true);
                      }}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Peso (kg)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      className="h-8 text-xs"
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
                    <Label className="text-[11px]">Talla (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      className="h-8 text-xs"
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
              ) : null}
            </CardContent>
          </Card>

          {/* 2. NOTA CLÍNICA SOAP UNIFICADA */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">Nota Clínica SOAP</CardTitle>
                {!isFinalized ? (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => setShowProtocolPicker((v) => !v)}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      {showProtocolPicker ? 'Ocultar protocolos' : 'Protocolos'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      disabled={busy}
                      onClick={() => void handleSaveAsProtocol()}
                    >
                      <BookOpenCheck className="h-3.5 w-3.5" />
                      Guardar protocolo
                    </Button>
                  </div>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Motivo + Tiempo */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Label className="text-xs">Motivo de consulta *</Label>
                  <Input
                    disabled={isFinalized}
                    placeholder="Ej. Tos y dolor de garganta, ardor al orinar, control de presión..."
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

              {/* Sugerencias en vivo de Base de Conocimientos */}
              {!isFinalized && (visibleProtocols.length > 0 || protocolLoading) ? (
                <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50/50 p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-amber-900">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      Protocolos sugeridos (1 clic para autocompletar)
                    </span>
                    {protocolLoading ? (
                      <span className="text-[11px] text-amber-700">Buscando...</span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {visibleProtocols.map((proto) => {
                      const isApplied = appliedProtocol?.id === proto.id;
                      return (
                        <div
                          key={proto.id}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1.5 text-xs',
                            isApplied ? 'border-emerald-400 bg-emerald-50/50' : 'border-amber-200',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-foreground">{proto.name}</p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {proto.suggestedDiagnoses.map((d) => d.code).join(', ') || 'Sin CIE-10'}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant={isApplied ? 'secondary' : 'outline'}
                              className={cn(
                                'h-6 px-2 text-[11px]',
                                isApplied && 'bg-emerald-600 text-white hover:bg-emerald-700',
                              )}
                              onClick={() => applyClinicalProtocol(proto, false)}
                            >
                              {isApplied ? '✓ Aplicado' : 'Aplicar'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[10px] text-muted-foreground"
                              title="Reemplazar el texto actual con este protocolo"
                              onClick={() => applyClinicalProtocol(proto, true)}
                            >
                              Reemp.
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {appliedProtocol ? (
                    <div className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900">
                      ✓ Protocolo <strong>{appliedProtocol.name}</strong> aplicado en los cuadros
                      SOAP y Diagnósticos CIE-10 de abajo. Revise y ajuste los datos del paciente.
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 4 BLOQUES FIJOS Y GUIADOS (NO SE PUEDEN BORRAR LOS TÍTULOS, FÁCIL PARA CUALQUIER MÉDICO) */}
              <div className="space-y-3">
                {/* S — SUBJETIVO */}
                <div className="overflow-hidden rounded-lg border border-border bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#F0F7F9] px-3 py-1.5">
                    <div>
                      <span className="text-xs font-bold text-[#163F73]">
                        1. S — Anamnesis (¿Qué refiere el paciente?)
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Escriba lo que cuenta el paciente: qué siente, desde cuándo y cómo empezó.
                      </p>
                    </div>
                    {!isFinalized ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={dictating && activeSoapField === 'soapSubjective' ? 'destructive' : 'outline'}
                        className="h-7 bg-white text-[11px]"
                        onClick={() => toggleVoiceDictation('soapSubjective')}
                      >
                        {dictating && activeSoapField === 'soapSubjective' ? (
                          <MicOff className="h-3 w-3" />
                        ) : (
                          <Mic className="h-3 w-3" />
                        )}
                        {dictating && activeSoapField === 'soapSubjective'
                          ? 'Escuchando...'
                          : 'Dictar'}
                      </Button>
                    ) : null}
                  </div>
                  <div className="p-2.5">
                    <Textarea
                      rows={3}
                      disabled={isFinalized}
                      className="resize-y border-0 p-1 text-sm shadow-none focus-visible:ring-0"
                      placeholder="Ej. Paciente refiere dolor de garganta, tos seca y sensación de alza térmica desde hace 2 días..."
                      value={fields.soapSubjective}
                      onFocus={() => setActiveSoapField('soapSubjective')}
                      onChange={(e) => {
                        setFields((f) => ({ ...f, soapSubjective: e.target.value }));
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>

                {/* O — OBJETIVO / EXAMEN FÍSICO */}
                <div className="overflow-hidden rounded-lg border border-border bg-white">
                  <div className="border-b border-border bg-[#F0F7F9] px-3 py-1.5">
                    <span className="text-xs font-bold text-[#163F73]">
                      2. O — Examen Físico / Clínico (¿Qué encontró al revisarlo?)
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      Marque opciones rápidas (se reemplazan sin duplicarse) o escriba libremente sus
                      hallazgos.
                    </p>
                  </div>
                  <div className="space-y-2 p-2.5">
                    {!isFinalized ? (
                      <div className="flex flex-wrap gap-1.5">
                        {PHYSICAL_EXAM_PRESETS.map((preset) => {
                          const isSelected = fields.soapObjective.includes(preset.text);
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => togglePhysicalExamPreset(preset)}
                              className={cn(
                                'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                                isSelected
                                  ? 'border-[#138092] bg-[#138092] text-white'
                                  : 'border-border bg-[#F8FAFC] text-foreground hover:border-[#138092]/60',
                              )}
                            >
                              {isSelected ? '✓ ' : '+ '}
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    <Textarea
                      rows={3}
                      disabled={isFinalized}
                      className="resize-y border border-border/60 p-2 text-sm shadow-none"
                      placeholder="Ej. Orofaringe congestiva, amígdalas hipertróficas sin exudado. Pulmones: MV pasa bien en ACP..."
                      value={fields.soapObjective}
                      onFocus={() => setActiveSoapField('soapObjective')}
                      onChange={(e) => {
                        setFields((f) => ({ ...f, soapObjective: e.target.value }));
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>

                {/* A — APRECIACIÓN CLÍNICA */}
                <div className="overflow-hidden rounded-lg border border-border bg-white">
                  <div className="border-b border-border bg-[#F0F7F9] px-3 py-1.5">
                    <span className="text-xs font-bold text-[#163F73]">
                      3. A — Apreciación Clínica (resumen opcional)
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      Opcional: breve criterio médico del caso. El diagnóstico oficial (Presuntivo
                      o Definitivo) se coloca en el bloque de Diagnósticos CIE-10 de abajo.
                    </p>
                  </div>
                  <div className="p-2.5">
                    <Textarea
                      rows={2}
                      disabled={isFinalized}
                      className="resize-y border-0 p-1 text-sm shadow-none focus-visible:ring-0"
                      placeholder="Ej. Cuadro compatible con infección respiratoria aguda alta de probable etiología viral..."
                      value={fields.soapAssessment}
                      onFocus={() => setActiveSoapField('soapAssessment')}
                      onChange={(e) => {
                        setFields((f) => ({ ...f, soapAssessment: e.target.value }));
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>

                {/* P — PLAN DE MANEJO */}
                <div className="overflow-hidden rounded-lg border border-border bg-white">
                  <div className="border-b border-border bg-[#F0F7F9] px-3 py-1.5">
                    <span className="text-xs font-bold text-[#163F73]">
                      4. P — Plan de Manejo Médico
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      Conducta médica: tratamiento indicado, exámenes auxiliares solicitados o
                      interconsultas.
                    </p>
                  </div>
                  <div className="p-2.5">
                    <Textarea
                      rows={2}
                      disabled={isFinalized}
                      className="resize-y border-0 p-1 text-sm shadow-none focus-visible:ring-0"
                      placeholder="Ej. Tratamiento sintomático según receta adjunta. Control en 48 horas si no mejora..."
                      value={fields.soapPlan}
                      onFocus={() => setActiveSoapField('soapPlan')}
                      onChange={(e) => {
                        setFields((f) => ({ ...f, soapPlan: e.target.value }));
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Recomendaciones y Signos de Alarma (expandible verticalmente) + Próximo control */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-bold text-[#163F73]">
                      Recomendaciones y Signos de Alarma para el Paciente
                    </Label>
                    {!isFinalized ? (
                      <button
                        type="button"
                        onClick={toggleStandardWarningSigns}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                          fields.recommendations.includes(STANDARD_WARNING_SIGNS)
                            ? 'border-[#138092] bg-[#138092] text-white'
                            : 'border-border bg-white text-foreground hover:border-[#138092]',
                        )}
                      >
                        {fields.recommendations.includes(STANDARD_WARNING_SIGNS)
                          ? '✓ Signos de alarma incluidos'
                          : '+ Incluir signos de alarma estándar'}
                      </button>
                    ) : null}
                  </div>
                  <Textarea
                    rows={4}
                    disabled={isFinalized}
                    className="min-h-[100px] resize-y text-sm leading-relaxed"
                    placeholder="Indicaciones para casa: dieta, reposo, hidratación y signos de alarma por los que debe volver..."
                    value={fields.recommendations}
                    onChange={(e) => {
                      setFields((f) => ({ ...f, recommendations: e.target.value }));
                      setIsDirty(true);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-[#163F73]">
                    Próximo control (opcional)
                  </Label>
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

              {/* Notas de reevaluación posterior (solo si el paciente queda en observación) */}
              <div className="border-t border-border pt-2">
                <button
                  type="button"
                  onClick={() => setShowClassicFields((v) => !v)}
                  className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                  {showClassicFields ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Notas de observación / reevaluación posterior (opcional — no es necesario en una
                  consulta normal)
                </button>
                {showClassicFields ? (
                  <div className="mt-2.5 space-y-2.5">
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
                    {!isFinalized ? (
                      <form
                        onSubmit={(e) => void handleAddEvolutionNote(e)}
                        className="flex gap-2"
                      >
                        <Input
                          placeholder="Agregar nota de evolución cronológica con fecha y autor..."
                          value={newEvolutionNote}
                          onChange={(e) => setNewEvolutionNote(e.target.value)}
                        />
                        <Button type="submit" size="sm" variant="outline" disabled={busy}>
                          <Plus className="h-3.5 w-3.5" />
                          Nota
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {consultation.evolutionNotes.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {consultation.evolutionNotes.map((n) => (
                    <li
                      key={n.id}
                      className="rounded border border-border bg-muted/30 px-2.5 py-1.5"
                    >
                      <p className="text-foreground">{n.content}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {n.author?.fullName ?? '-'} ·{' '}
                        {new Date(n.createdAt).toLocaleString('es-PE', {
                          timeZone: 'America/Lima',
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          {/* 5. DIAGNÓSTICOS CIE-10 (BARRA TURQUESA SGSS + TABLA 3 COLUMNAS) */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between bg-[#138092] px-4 py-2 text-white">
              <span className="text-xs font-bold uppercase tracking-wider">
                Diagnóstico (CIE-10 · Presuntivo / Definitivo)
              </span>
              <Badge className="bg-white/20 text-[11px] text-white">
                {diagnoses.length} registrado(s)
              </Badge>
            </div>
            <CardHeader className="sr-only">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Diagnósticos CIE-10 (P / D / R)</CardTitle>
                <Badge variant={diagnoses.length > 0 ? 'secondary' : 'warning'} className="text-[11px]">
                  {diagnoses.length} diagnóstico(s)
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!isFinalized ? (
                <div className="space-y-1.5">
                  <SearchInput
                    placeholder="Buscar CIE-10 por código (J00, I10) o descripción (gastritis, anemia)..."
                    value={cieQuery}
                    onChange={setCieQuery}
                    loading={cieLoading}
                  />
                  {visibleCieResults.length > 0 ? (
                    <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                      {visibleCieResults.map((item) => (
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
                  Requerido al menos 1 diagnóstico CIE-10 para finalizar y firmar (NTS 139).
                </p>
              ) : (
                <div className="space-y-1.5">
                  {diagnoses.map((d, idx) => (
                    <div
                      key={d.cie10Id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 p-2 text-xs"
                    >
                      <div className="min-w-[180px] flex-1">
                        <span className="font-mono font-bold text-primary">{d.code}</span>{' '}
                        <span className="font-medium text-foreground">{d.description}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Select
                          disabled={isFinalized}
                          className="h-7 w-28 text-xs"
                          value={d.diagnosisType}
                          onChange={(e) => {
                            const val = e.target.value as
                              | 'PRESUNTIVO'
                              | 'DEFINITIVO'
                              | 'REPETITIVO';
                            setDiagnoses((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, diagnosisType: val } : row,
                              ),
                            );
                            setIsDirty(true);
                          }}
                        >
                          <option value="PRESUNTIVO">Presuntivo (P)</option>
                          <option value="DEFINITIVO">Definitivo (D)</option>
                          <option value="REPETITIVO">Repetitivo (R)</option>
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
                            className="h-6 w-6 p-0 text-rose-600"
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

          {/* 4. ADDENDAS Y RECTIFICACIONES (SOLO EN CONSULTAS FINALIZADAS) */}
          {isFinalized ? (
            <Card className="border-amber-300">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Addendas y Rectificaciones (NTS 139-MINSA)
                </CardTitle>
                <CardDescription>
                  El registro firmado nunca se sobrescribe. Toda aclaración se anexa con autor y
                  fecha.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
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
                            {am.author?.fullName ?? '-'} ·{' '}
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

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <form
                    onSubmit={(e) => void handleAddAddendum(e)}
                    className="space-y-2 rounded-md border border-border p-2.5"
                  >
                    <p className="text-xs font-semibold">Registrar Addenda</p>
                    <Input
                      placeholder="Motivo (opcional)"
                      value={addendumReason}
                      onChange={(e) => setAddendumReason(e.target.value)}
                    />
                    <Textarea
                      rows={2}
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
                    className="space-y-2 rounded-md border border-border p-2.5"
                  >
                    <p className="text-xs font-semibold">Registrar Rectificación</p>
                    <Select value={rectSection} onChange={(e) => setRectSection(e.target.value)}>
                      <option value="SOAP_SUBJECTIVE">SOAP Subjetivo</option>
                      <option value="SOAP_OBJECTIVE">SOAP Objetivo</option>
                      <option value="SOAP_ASSESSMENT">SOAP Análisis</option>
                      <option value="SOAP_PLAN">SOAP Plan</option>
                      <option value="CHIEF_COMPLAINT">Motivo de consulta</option>
                      <option value="DIAGNOSES">Diagnósticos</option>
                      <option value="VITAL_SIGNS">Signos vitales</option>
                    </Select>
                    <Input
                      required
                      placeholder="Motivo obligatorio *"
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

        {/* BLOQUE DE CIERRE: PLAN DE TRABAJO — RECETA MÉDICA Y ÓRDENES AUXILIARES (ANCHO COMPLETO) */}
        <div className="min-w-0">
          <Card className="overflow-hidden">
            <div className="bg-[#138092] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white">
              Plan de Trabajo · Receta Médica y Exámenes Auxiliares
            </div>
            <CardHeader className="pb-2 pt-3">
              {/* Switcher segmentado */}
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setRightTab('rx')}
                  title="Atajo: Alt+R"
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                    rightTab === 'rx'
                      ? 'bg-background text-primary shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Pill className="h-3.5 w-3.5" />
                  Receta DCI
                  {issuedRxCount + rxItems.length > 0 ? (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {issuedRxCount + rxItems.length}
                    </Badge>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('orders')}
                  title="Atajo: Alt+L"
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                    rightTab === 'orders'
                      ? 'bg-background text-primary shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Lab / Imágenes
                  {issuedOrdersCount > 0 ? (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {issuedOrdersCount}
                    </Badge>
                  ) : null}
                </button>
              </div>
            </CardHeader>

            <CardContent className="max-h-[calc(100vh-11rem)] space-y-3 overflow-y-auto pt-1">
              {rightTab === 'rx' ? (
                <>
                  {/* Recetas ya emitidas */}
                  {consultation.prescriptions.length > 0 ? (
                    <div className="space-y-2">
                      {consultation.prescriptions.map((rx) => (
                        <div
                          key={rx.id}
                          className="rounded-md border border-emerald-300 bg-emerald-50/40 p-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <strong className="text-foreground">{rx.prescriptionNumber}</strong>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => void onOpenPrescriptionPdf(rx.id)}
                            >
                              <FileText className="h-3 w-3" />
                              PDF
                            </Button>
                          </div>
                          <ul className="mt-1.5 space-y-1 text-[11px]">
                            {rx.items.map((it) => (
                              <li key={it.id} className="text-foreground">
                                • <strong>{it.medicationNameSnapshot}</strong>{' '}
                                {it.concentrationSnapshot ?? ''} — {it.dose}, {it.frequency},{' '}
                                {it.duration} ({it.totalQuantity} {it.quantityUnit})
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <PrescriptionBuilderSection
                    busy={busy}
                    patientFullName={consultation.patient.fullName}
                    patientAllergies={resolvedAllergies}
                    suggestedGroupCodes={appliedProtocol?.medicationGroupCodes ?? []}
                    rxItems={rxItems}
                    setRxItems={setRxItems}
                    rxValidUntil={rxValidUntil}
                    setRxValidUntil={setRxValidUntil}
                    rxGeneralIndications={rxGeneralIndications}
                    setRxGeneralIndications={setRxGeneralIndications}
                    consent={rxConsent}
                    setConsent={setRxConsent}
                    onEmitPrescription={handleEmitPrescription}
                  />
                </>
              ) : (
                <>
                  {/* Órdenes ya emitidas + resultados y adjuntos en tiempo real */}
                  {liveOrders.length > 0 ? (
                    <ul className="space-y-2 text-xs">
                      {liveOrders.map((ord) => {
                        const statusVariant: 'success' | 'warning' | 'secondary' | 'outline' =
                          ord.trayStatus === 'COMPLETADA'
                            ? 'success'
                            : ord.trayStatus === 'EN_PROCESO'
                              ? 'warning'
                              : ord.trayStatus === 'CANCELADA'
                                ? 'outline'
                                : 'secondary';
                        const hasCritical = (ord.results ?? []).some((r) => r.isCriticalAbnormal);
                        return (
                          <li
                            key={ord.id}
                            className={`space-y-1.5 rounded-md border p-2.5 ${
                              hasCritical
                                ? 'border-destructive/60 bg-destructive/5'
                                : 'border-border bg-muted/20'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <strong className="text-foreground">{ord.orderNumber}</strong>
                                  <Badge variant="outline" className="text-[10px]">
                                    {ord.ancillaryTypeLabel}
                                  </Badge>
                                  <Badge variant={statusVariant} className="text-[10px]">
                                    {ord.trayStatus}
                                  </Badge>
                                  {hasCritical ? (
                                    <Badge
                                      variant="outline"
                                      className="border-rose-300 bg-rose-100 text-[10px] text-rose-800"
                                    >
                                      VALOR CRÍTICO
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {ord.requestedStudyName}
                                </p>
                              </div>
                            </div>

                            {ord.attachments && ord.attachments.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {ord.attachments.map((att) => (
                                  <Button
                                    key={att.id}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 border-emerald-400 bg-emerald-50/70 px-2 text-[11px] text-emerald-900 hover:bg-emerald-100"
                                    onClick={() => void openLabDocumentModal(att)}
                                  >
                                    <Eye className="h-3 w-3" />
                                    {att.title || att.originalFilename}
                                  </Button>
                                ))}
                              </div>
                            ) : null}

                            {ord.results && ord.results.length > 0 ? (
                              <div className="space-y-1.5 border-t border-border/60 pt-1.5">
                                {ord.results.map((res) => (
                                  <div
                                    key={res.id}
                                    className="space-y-1 rounded bg-background/80 p-2 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="font-semibold text-foreground">
                                        {res.reportTitle ?? res.resultCode}
                                      </span>
                                      <Badge
                                        variant={
                                          res.status === 'FINAL_VALIDATED' ? 'success' : 'warning'
                                        }
                                        className="text-[10px]"
                                      >
                                        {res.status === 'FINAL_VALIDATED'
                                          ? 'Autorizado'
                                          : 'Preliminar'}
                                      </Badge>
                                    </div>
                                    {res.reportContent ? (
                                      <p className="whitespace-pre-wrap text-foreground/90">
                                        {res.reportContent}
                                      </p>
                                    ) : null}
                                    {res.summaryText ? (
                                      <p className="text-muted-foreground">
                                        <strong>Conclusión:</strong> {res.summaryText}
                                      </p>
                                    ) : null}
                                    {res.attachments.length > 0 ? (
                                      <div className="flex flex-wrap gap-1 pt-0.5">
                                        {res.attachments.map((att) => (
                                          <Button
                                            key={att.id}
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-6 px-2 text-[10px]"
                                            onClick={() => void openLabDocumentModal(att)}
                                          >
                                            <Eye className="h-3 w-3" />
                                            {att.originalFilename}
                                          </Button>
                                        ))}
                                      </div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  {!isFinalized &&
                  onReturnToQueue &&
                  (consultation.ancillaryOrders ?? []).some(
                    (o) => o.trayStatus === 'PENDIENTE' || o.trayStatus === 'EN_PROCESO',
                  ) ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
                      <div className="min-w-0 flex-1 text-amber-950">
                        <strong>Paciente enviado a Laboratorio:</strong> puede guardar este borrador
                        y volver a su cola para atender a otros pacientes mientras le sacan las
                        pruebas. Cuando Laboratorio suba los resultados, aparecerá el aviso en su
                        bandeja.
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-amber-700 text-white hover:bg-amber-800"
                        disabled={busy}
                        onClick={() => void handleSaveAndSendToLab()}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Guardar y atender siguiente paciente
                      </Button>
                    </div>
                  ) : null}

                  <HospitalAncillaryOrderBuilder
                    busy={busy}
                    patientSex={resolvedSex}
                    diagnoses={diagnoses.map((d) => ({ code: d.code, description: d.description }))}
                    suggestedPanelCodes={appliedProtocol?.studyPanelCodes ?? []}
                    defaultIndication={
                      diagnoses[0]
                        ? `${diagnoses[0].code} - ${diagnoses[0].description}`
                        : fields.chiefComplaint
                    }
                    onSubmitOrder={handleEmitHospitalOrder}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* VENTANA MODAL VISOR DE RESULTADOS DE LABORATORIO (MUESTRA CADA EXAMEN, SU ESTADO Y SUS PDFs/IMÁGENES) */}
      <Dialog open={labViewerOpen} onOpenChange={setLabViewerOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="h-4 w-4 text-teal-700" />
                  Resultados de Laboratorio · {consultation.patient.fullName}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Estado de cada examen solicitado y visor directo de archivos (PDF / Imagen).
                </DialogDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                disabled={refreshingLab}
                onClick={() => void refreshLabOrders()}
              >
                <RefreshCw className={cn('h-3 w-3', refreshingLab && 'animate-spin')} />
                Actualizar
              </Button>
            </div>
          </DialogHeader>

          {/* Detalle por orden y por cada examen solicitado (incluso si aún no subieron archivo o marcaron No disponible) */}
          <div className="space-y-2.5">
            {liveOrders.map((ord) => {
              const ordDocs = [
                ...(ord.attachments ?? []),
                ...(ord.results ?? []).flatMap((r) => r.attachments ?? []),
              ];
              const uniqueOrdDocs = Array.from(new Map(ordDocs.map((d) => [d.id, d])).values());
              const lines = ord.studyLines ?? [];
              return (
                <div key={ord.id} className="rounded-lg border border-border bg-muted/15 p-3 text-xs">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-[#163F73]">{ord.orderNumber}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {ord.ancillaryTypeLabel}
                      </Badge>
                      <Badge
                        variant={
                          ord.trayStatus === 'COMPLETADA'
                            ? 'success'
                            : ord.trayStatus === 'EN_PROCESO'
                              ? 'warning'
                              : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {ord.trayStatus}
                      </Badge>
                    </div>
                  </div>

                  {lines.length > 0 ? (
                    <ul className="space-y-1.5">
                      {lines.map((ln) => {
                        const prefix = ln.name.trim().toLowerCase();
                        const lineDocs = uniqueOrdDocs.filter((d) =>
                          (d.title ?? '').toLowerCase().startsWith(prefix),
                        );
                        const unavail = (ord.results ?? []).find(
                          (r) =>
                            (r.reportTitle ?? '').trim().toLowerCase() ===
                              `no disponible — ${prefix}` ||
                            ((r.summaryText ?? '').toUpperCase().includes('NO_DISPONIBLE') &&
                              (r.reportTitle ?? '').toLowerCase().includes(prefix)),
                        );
                        return (
                          <li
                            key={ln.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-white px-2.5 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-semibold text-foreground">{ln.name}</span>
                              {unavail?.reportContent ? (
                                <p className="text-[11px] text-rose-700">
                                  Motivo: {unavail.reportContent}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {lineDocs.length > 0 ? (
                                lineDocs.map((doc) => (
                                  <Button
                                    key={doc.id}
                                    type="button"
                                    size="sm"
                                    variant={labPreview?.docId === doc.id ? 'default' : 'outline'}
                                    className="h-7 text-[11px]"
                                    onClick={() => void openLabDocumentModal(doc)}
                                  >
                                    <Eye className="h-3 w-3" />
                                    Ver {doc.originalFilename}
                                  </Button>
                                ))
                              ) : unavail ? (
                                <Badge
                                  variant="outline"
                                  className="border-rose-300 bg-rose-50 text-[10px] text-rose-800"
                                >
                                  No disponible en laboratorio
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[10px]">
                                  Sin archivo subido
                                </Badge>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">{ord.requestedStudyName}</p>
                  )}

                  {/* Archivos generales/combinados que no están ligados a una línea específica */}
                  {uniqueOrdDocs.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
                      {uniqueOrdDocs.map((doc) => (
                        <Button
                          key={doc.id}
                          type="button"
                          size="sm"
                          variant={labPreview?.docId === doc.id ? 'default' : 'outline'}
                          className="h-7 text-[11px]"
                          onClick={() => void openLabDocumentModal(doc)}
                        >
                          <Download className="h-3 w-3" />
                          {doc.title || doc.originalFilename}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      Laboratorio aún no ha subido archivos PDF/imagen para esta orden.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {labPreview?.loading ? (
            <div className="flex h-[50vh] items-center justify-center text-sm text-muted-foreground">
              Cargando archivo de resultados...
            </div>
          ) : labPreview?.error ? (
            <Alert variant="error">{labPreview.error}</Alert>
          ) : labPreview?.url ? (
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">
                  {labPreview.title} ({labPreview.filename})
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={labPreview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 font-medium text-foreground hover:bg-muted"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir en pestaña nueva
                  </a>
                  <a
                    href={labPreview.url}
                    download={labPreview.filename}
                    className="inline-flex items-center gap-1 rounded-md bg-[#138092] px-2.5 py-1 font-medium text-white hover:bg-[#0f6b7a]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar
                  </a>
                </div>
              </div>
              {labPreview.mimeType.startsWith('image/') ? (
                <div className="flex max-h-[60vh] justify-center overflow-auto rounded-md border border-border bg-muted/20 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={labPreview.url}
                    alt={labPreview.filename}
                    className="max-h-[56vh] w-auto object-contain"
                  />
                </div>
              ) : (
                <iframe
                  src={labPreview.url}
                  title={labPreview.filename}
                  className="h-[60vh] w-full rounded-md border border-border bg-white"
                />
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
