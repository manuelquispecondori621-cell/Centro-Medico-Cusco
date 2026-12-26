import { apiFetch, apiFetchBlob, setCsrfToken } from './api-client';

export interface AuthUserProfile {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
  doctorId: string | null;
}

export interface PatientRecord {
  id: string;
  medicalRecordNumber: string;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  fullName: string;
  birthDate: string;
  calculatedAge: { years: number; months: number; days: number; label: string };
  biologicalSex: string;
  bloodType: string | null;
  phone: string | null;
  whatsappPhone: string | null;
  whatsappOptIn: boolean;
  email: string | null;
  ubigeoCode: string | null;
  addressLine: string | null;
  isActive: boolean;
  primaryIdentifier: {
    id: string;
    identifierType: string;
    identifierNumber: string;
    issuingCountry: string;
  } | null;
  contacts: Array<{
    id: string;
    fullName: string;
    relationship: string;
    phone: string;
    isEmergencyContact: boolean;
  }>;
  allergies: Array<{
    id: string;
    allergenType: string;
    allergenName: string;
    severity: string;
    reactionDescription: string | null;
    clinicalStatus: string;
  }>;
  personalHistories: Array<{
    id: string;
    category: string;
    conditionName: string;
    diagnosedYear: number | null;
    notes: string | null;
  }>;
  familyHistories: Array<{
    id: string;
    category: string;
    conditionName: string;
    familyRelationship: string | null;
    notes: string | null;
  }>;
}

export interface SpecialtyRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  defaultDurationMin: number;
  isActive: boolean;
  activeDoctorsCount?: number;
  doctors: Array<{
    doctorId: string;
    shortCode: string;
    cmpNumber: string;
    fullName: string;
    isActive: boolean;
    isPrimary: boolean;
  }>;
}

export interface DoctorRecord {
  id: string;
  userId: string;
  shortCode: string;
  cmpNumber: string;
  rneNumber: string | null;
  professionalLicenseType: string;
  availabilityMode?: 'FIXED' | 'ON_CALL';
  defaultSlotDurationMin: number;
  signatureText: string | null;
  isActive: boolean;
  fullName: string;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  contact: {
    email: string;
    phone: string | null;
  };
  specialties: Array<{
    specialtyId: string;
    code: string;
    name: string;
    specialtyRegistryCode: string | null;
    isPrimary: boolean;
  }>;
}

export interface ConsultingRoomRecord {
  id: string;
  code: string;
  name: string;
  floor: string | null;
  area: string | null;
  isActive: boolean;
}

export interface DoctorScheduleRecord {
  id: string;
  doctorId: string;
  doctorShortCode: string;
  doctorFullName: string;
  specialtyId: string;
  specialtyCode: string;
  specialtyName: string;
  consultingRoomId: string | null;
  consultingRoomCode: string | null;
  consultingRoomName: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  breakStartTime: string | null;
  breakEndTime: string | null;
  slotDurationMin: number;
  validFrom: string;
  validTo: string | null;
  isActive: boolean;
}

export interface ScheduleExceptionRecord {
  id: string;
  doctorId: string;
  exceptionType: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  isActive: boolean;
  doctor: { shortCode: string; user: { firstName: string; lastName: string } };
  consultingRoom: { code: string; name: string } | null;
}

export interface HolidayRecord {
  id: string;
  holidayDate: string;
  name: string;
  description: string | null;
  isNational: boolean;
  isActive: boolean;
}

export interface DailyAvailabilityResponse {
  date: string;
  dayOfWeek: number;
  availabilityMode?: 'FIXED' | 'ON_CALL';
  isHoliday: boolean;
  holidayName: string | null;
  slots: Array<{
    startTime: string;
    endTime: string;
    startsAt: string;
    endsAt: string;
    specialtyId: string;
    specialtyName: string;
    consultingRoomId: string | null;
    consultingRoomCode: string | null;
    available: boolean;
    blockedReason: string | null;
  }>;
}

export type AgendaAppointmentStatus =
  'PROGRAMADA' | 'EN_ESPERA' | 'EN_CONSULTA' | 'ATENDIDA' | 'CANCELADA' | 'NO_ASISTIO';

export type QueuePriorityType = 'NORMAL' | 'PREFERENTIAL' | 'URGENT';

export interface WhatsappReminderInfo {
  eligible: boolean;
  deliveryMode: 'MANUAL_WA_ME_LINK';
  waMeUrl: string | null;
  normalizedPhone: string | null;
  messagePreview: string | null;
  reason: string | null;
  disclaimer: string;
}

export interface AppointmentUserSummary {
  id: string;
  username: string;
  fullName: string;
}

export interface AppointmentStatusHistoryEntry {
  id: string;
  previousStatus: AgendaAppointmentStatus | null;
  newStatus: AgendaAppointmentStatus;
  reason: string | null;
  changedBy: AppointmentUserSummary | null;
  changedAt: string;
}

export interface AppointmentRecord {
  id: string;
  appointmentCode: string;
  status: AgendaAppointmentStatus;
  dbStatus: string;
  allowedNextStatuses: AgendaAppointmentStatus[];
  paymentStatusDecoupled: true;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  appointmentType: string;
  bookingChannel: string;
  reason: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  version: number;
  patient: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
    phone: string | null;
    whatsappPhone: string | null;
    whatsappOptIn: boolean;
    primaryIdentifier: { identifierType: string; identifierNumber: string } | null;
  };
  doctor: {
    id: string;
    shortCode: string;
    cmpNumber: string;
    fullName: string;
  };
  specialty: {
    id: string;
    code: string;
    name: string;
    defaultDurationMin: number;
  };
  consultingRoom: {
    id: string;
    code: string;
    name: string;
    floor: string | null;
  } | null;
  waitingQueue: {
    id: string;
    ticketNumber: string;
    queueDate: string;
    priority: QueuePriorityType;
    status: string;
    checkedInAt: string;
    calledAt: string | null;
    attendedAt: string | null;
    completedAt: string | null;
    consultingRoom: { id: string; code: string; name: string } | null;
  } | null;
  whatsappReminder: WhatsappReminderInfo;
  createdBy: AppointmentUserSummary | null;
  updatedBy: AppointmentUserSummary | null;
  cancelledBy: AppointmentUserSummary | null;
  createdAt: string;
  updatedAt: string;
  statusHistory?: AppointmentStatusHistoryEntry[];
}

export interface AppointmentSummaryCounts {
  total: number;
  byStatus: Record<AgendaAppointmentStatus, number>;
}

export interface DailyAppointmentsResponse {
  date: string;
  isHoliday: boolean;
  holidayName: string | null;
  items: AppointmentRecord[];
  summary: AppointmentSummaryCounts;
}

export interface WeeklyAppointmentsResponse {
  weekStart: string;
  weekEnd: string;
  days: Array<{
    date: string;
    dayOfWeek: number;
    isHoliday: boolean;
    holidayName: string | null;
    appointments: AppointmentRecord[];
    count: number;
  }>;
  summary: AppointmentSummaryCounts;
}

export interface WaitingQueueItem {
  id: string;
  ticketNumber: string;
  queueDate: string;
  priority: QueuePriorityType;
  queueStatus: string;
  waitMinutes: number;
  checkedInAt: string;
  calledAt: string | null;
  attendedAt: string | null;
  completedAt: string | null;
  consultingRoom: { id: string; code: string; name: string; floor: string | null } | null;
  triageVitals?: {
    weightKg: number | null;
    heightCm: number | null;
    bmi: number | null;
    temperatureCelsius: number | null;
    systolicBpMmhg: number | null;
    diastolicBpMmhg: number | null;
    heartRateBpm: number | null;
    respiratoryRateRpm: number | null;
    oxygenSaturationPct: number | null;
    notes: string | null;
    recordedAt: string;
  } | null;
  appointment: AppointmentRecord;
}

export interface WaitingQueueResponse {
  date: string;
  summary: {
    total: number;
    waiting: number;
    inAttention: number;
    completed: number;
  };
  items: WaitingQueueItem[];
}

export interface Cie10Item {
  id: string;
  code: string;
  description: string;
  chapter: string | null;
  parentCode: string | null;
  catalogVersion: string | null;
}

export interface MedicationCatalogItem {
  id: string;
  code: string;
  genericName: string;
  commercialName: string | null;
  presentation: string | null;
  concentration: string;
  pharmaceuticalForm: string;
  administrationRoute: string;
  therapeuticClass?: string | null;
  requiresPrescription?: boolean;
  isControlled: boolean;
  isActive: boolean;
}

export interface ClinicalProtocolItem {
  id: string;
  code: string;
  name: string;
  chiefComplaintText: string;
  keywords: string[];
  illnessDuration: string | null;
  anamnesis: string | null;
  physicalExam: string | null;
  assessment: string | null;
  clinicalPlan: string | null;
  recommendations: string | null;
  warningSigns: string | null;
  nextControlDays: number | null;
  suggestedDiagnoses: Array<{
    cie10Id: string;
    code: string;
    description: string;
    diagnosisType: string;
    isPrimary: boolean;
  }>;
  medicationGroupCodes: string[];
  studyPanelCodes: string[];
  studyCodes: string[];
  source: string;
  isClinicallyReviewed: boolean;
  usageCount: number;
}

export interface MedicationGroupItemEntry {
  id: string;
  medicationId: string | null;
  genericName: string;
  commercialName: string | null;
  presentation: string | null;
  concentration: string;
  pharmaceuticalForm: string;
  administrationRoute: string;
  dose: string;
  frequency: string;
  duration: string;
  totalQuantity: number;
  quantityUnit: string;
  instructions: string | null;
  isOptional: boolean;
}

export interface MedicationGroupRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  indication: string | null;
  population: string;
  keywords: string[];
  isClinicallyReviewed: boolean;
  items: MedicationGroupItemEntry[];
}

export interface AncillaryStudyCatalogItem {
  id: string;
  code: string;
  name: string;
  ancillaryType: string;
  section: string;
  sectionLabel: string;
  specimen: string | null;
  preparation: string | null;
  requiresFasting: boolean;
  isCommon: boolean;
}

export interface AncillaryStudySection {
  section: string;
  sectionLabel: string;
  studies: AncillaryStudyCatalogItem[];
}

export interface AncillaryStudyPanelRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  ancillaryType: string;
  studyIds: string[];
  studyCodes: string[];
  studyNames: string[];
}

export interface AncillaryStudyCatalogResponse {
  sections: AncillaryStudySection[];
  panels: AncillaryStudyPanelRecord[];
}

export interface VitalSignRecord {
  id: string;
  recordedAt: string;
  systolicBpMmhg: number | null;
  diastolicBpMmhg: number | null;
  heartRateBpm: number | null;
  respiratoryRateRpm: number | null;
  temperatureCelsius: number | null;
  oxygenSaturationPct: number | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  capillaryGlucoseMgDl: number | null;
  painScaleScore: number | null;
  notes: string | null;
  recordedBy: AppointmentUserSummary | null;
}

export interface ConsultationDiagnosisRecord {
  id: string;
  cie10Id: string;
  code: string;
  description: string;
  chapter: string | null;
  diagnosisType: 'PRESUMPTIVE' | 'DEFINITIVE' | 'REPEATED';
  diagnosisTypeLabel: string;
  isPrimary: boolean;
  clinicalNotes: string | null;
}

export interface ConsultationAmendmentRecord {
  id: string;
  amendmentKind: 'ADDENDUM' | 'RECTIFICATION';
  targetSection: string | null;
  reason: string | null;
  content: string;
  previousSnapshot: { section?: string; originalValue?: unknown } | null;
  author: AppointmentUserSummary | null;
  signedAt: string;
  createdAt: string;
}

export interface PrescriptionItemRecord {
  id: string;
  medicationId: string | null;
  medicationCodeSnapshot: string | null;
  medicationNameSnapshot: string;
  commercialNameSnapshot: string | null;
  presentationSnapshot: string | null;
  concentrationSnapshot: string | null;
  pharmaceuticalFormSnapshot: string | null;
  dciDescription: string;
  dose: string;
  frequency: string;
  administrationRoute: string;
  duration: string;
  totalQuantity: number;
  quantityUnit: string;
  instructions: string | null;
  sortOrder: number;
}

export interface PrescriptionRecord {
  id: string;
  prescriptionNumber: string;
  consultationId: string;
  status: string;
  issuedAt: string;
  validUntil: string | null;
  generalIndications: string | null;
  patient?: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    primaryDocument?: string | null;
  };
  pharmacyPaymentStatus?: 'PENDING_PAYMENT' | 'PAID_READY' | 'DISPENSED';
  paidAt?: string | null;
  dispensedAt?: string | null;
  dispensedNotes?: string | null;
  dispensedBy?: { id: string; fullName: string } | null;
  doctor?: {
    id: string;
    cmpNumber: string;
    rneNumber?: string | null;
    fullName: string;
  };
  specialty?: {
    id: string;
    code: string;
    name: string;
  };
  items: PrescriptionItemRecord[];
  pdfUrl: string;
  document: {
    documentId: string;
    documentCode: string;
    title: string;
  } | null;
}

export interface ConsultationDetailRecord {
  id: string;
  consultationCode: string;
  status: 'IN_PROGRESS' | 'SIGNED_CLOSED' | 'AMENDED' | 'CANCELLED';
  isFinalized: boolean;
  version: number;
  startedAt: string;
  draftSavedAt: string | null;
  closedAt: string | null;
  signedAt: string | null;
  appointment: {
    id: string;
    appointmentCode: string;
    date: string;
    startTime: string;
    status: AgendaAppointmentStatus;
    appointmentType: string;
    reason: string | null;
  };
  patient: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    birthDate: string;
    calculatedAge: { years: number; months: number; days: number; label: string };
    biologicalSex: string;
    bloodType: string | null;
    phone: string | null;
    primaryIdentifier: { identifierType: string; identifierNumber: string } | null;
    highlightedAllergies: Array<{
      id: string;
      allergenType: string;
      allergenName: string;
      reactionDescription: string | null;
      severity: 'MILD' | 'MODERATE' | 'SEVERE' | 'LIFE_THREATENING';
    }>;
    antecedents: {
      personal: Array<{
        id: string;
        category: string;
        conditionName: string;
        diagnosedYear: number | null;
        notes: string | null;
      }>;
      family: Array<{
        id: string;
        conditionName: string;
        familyRelationship: string | null;
        notes: string | null;
      }>;
    };
  };
  doctor: {
    id: string;
    shortCode: string;
    fullName: string;
    professionalLicenseType: string;
    cmpNumber: string;
    rneNumber: string | null;
    signatureText: string | null;
  };
  signedByDoctor: {
    id: string;
    fullName: string;
    cmpNumber: string;
    rneNumber: string | null;
  } | null;
  specialty: { id: string; code: string; name: string };
  consultingRoom: { id: string; code: string; name: string; floor: string | null } | null;
  chiefComplaint: string;
  illnessDuration: string | null;
  anamnesis: string | null;
  physicalExam: string | null;
  assessment: string | null;
  clinicalPlan: string | null;
  evolution: string | null;
  recommendations: string | null;
  nextControlDate: string | null;
  soap: {
    subjective: string | null;
    objective: string | null;
    assessment: string | null;
    plan: string | null;
  };
  vitalSigns: VitalSignRecord[];
  latestVitalSign: VitalSignRecord | null;
  diagnoses: ConsultationDiagnosisRecord[];
  evolutionNotes: Array<{
    id: string;
    noteType: string;
    content: string;
    author: AppointmentUserSummary | null;
    createdAt: string;
  }>;
  amendments: ConsultationAmendmentRecord[];
  prescriptions: Array<{
    id: string;
    prescriptionNumber: string;
    status: string;
    issuedAt: string;
    validUntil: string | null;
    generalIndications: string | null;
    itemsCount: number;
    hasArchivedPdf: boolean;
    items: PrescriptionItemRecord[];
  }>;
  ancillaryOrders?: Array<{
    id: string;
    orderNumber: string;
    ancillaryType: string;
    ancillaryTypeLabel: string;
    requestedStudyName: string;
    priority: string;
    status: string;
    trayStatus: 'PENDIENTE' | 'EN_PROCESO' | 'COMPLETADA' | 'CANCELADA';
    clinicalIndication?: string | null;
    observations?: string | null;
    orderedAt: string;
    studyLines?: Array<{
      id: string;
      code: string | null;
      name: string;
      section: string | null;
      specimen: string | null;
    }>;
    attachments?: Array<{
      id: string;
      documentCode: string;
      title: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      downloadPath: string;
    }>;
    results?: Array<{
      id: string;
      resultCode: string;
      status: string;
      reportTitle: string | null;
      reportContent: string | null;
      summaryText: string | null;
      observations: string | null;
      structuredValues?: unknown;
      isCriticalAbnormal: boolean;
      performedAt: string | null;
      authorizedAt: string | null;
      attachments: Array<{
        id: string;
        documentCode: string;
        title: string;
        originalFilename: string;
        mimeType: string;
        sizeBytes: number;
        downloadPath: string;
      }>;
    }>;
  }>;
}

export interface WorkbenchAppointmentItem {
  appointmentId: string;
  appointmentCode: string;
  date: string;
  startTime: string;
  endTime: string;
  status: AgendaAppointmentStatus;
  reason: string | null;
  specialty: { id: string; code: string; name: string };
  consultingRoom: { id: string; code: string; name: string } | null;
  doctor: { id: string; shortCode: string; cmpNumber: string; fullName: string };
  patient: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    calculatedAge: { label: string };
    biologicalSex: string;
    primaryIdentifier: { identifierType: string; identifierNumber: string } | null;
    activeAllergiesCount: number;
    hasSevereAllergy: boolean;
    allergyNames: string[];
  };
  waitingQueue: {
    id: string;
    ticketNumber: string;
    priority: QueuePriorityType;
    queueStatus: string;
    checkedInAt: string;
    waitMinutes: number;
  } | null;
  consultation: {
    id: string;
    consultationCode: string;
    status: string;
    signedAt: string | null;
  } | null;
  labSummary?: {
    totalLabCount: number;
    pendingLabCount: number;
    completedLabCount: number;
  };
}

export interface DoctorWorkbenchResponse {
  date: string;
  doctorId: string | null;
  summary: {
    totalToday: number;
    waitingCount: number;
    inConsultationCount: number;
    pendingCount: number;
    completedCount: number;
  };
  waitingAppointments: WorkbenchAppointmentItem[];
  inConsultationAppointments: WorkbenchAppointmentItem[];
  pendingAppointments: WorkbenchAppointmentItem[];
  completedAppointments: WorkbenchAppointmentItem[];
  patientsOfDay: WorkbenchAppointmentItem[];
}

export interface LinkedDocumentSummary {
  id: string;
  documentCode: string;
  title: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  currentVersionNumber: number;
  uploadedBy: AppointmentUserSummary | null;
  issuedAt: string;
  downloadPath: string;
}

export interface AuthorizedAncillaryResultRecord {
  id: string;
  resultCode: string;
  status: string;
  ancillaryOrder: {
    id: string;
    orderNumber: string;
    ancillaryType: string;
    ancillaryTypeLabel: string;
    requestedStudyName: string | null;
    orderedAt: string;
  };
  consultation: { id: string; consultationCode: string } | null;
  reportTitle: string | null;
  reportContent: string | null;
  summaryText: string | null;
  observations: string | null;
  isCriticalAbnormal: boolean;
  performedAt: string | null;
  authorizedAt: string;
  performedBy: AppointmentUserSummary | null;
  authorizedBy: AppointmentUserSummary | null;
  validatedByDoctor: {
    id: string;
    cmpNumber: string;
    rneNumber: string | null;
    fullName: string;
  } | null;
  attachments: LinkedDocumentSummary[];
}

export interface AncillaryOrderRecord {
  id: string;
  orderNumber: string;
  ancillaryType: 'LABORATORIO' | 'ECOGRAFIA' | 'RADIOGRAFIA' | 'OTROS';
  ancillaryTypeLabel: string;
  category: string;
  requestedStudyName: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  status: string;
  trayStatus: 'PENDIENTE' | 'EN_PROCESO' | 'COMPLETADA' | 'CANCELADA';
  clinicalIndication: string | null;
  observations: string | null;
  requestDetails?: {
    fastingRequired?: boolean;
    pregnancyStatus?: string;
    lastMenstrualPeriod?: string;
    currentMedications?: string;
    specimenNotes?: string;
    [key: string]: unknown;
  } | null;
  studyLines?: Array<{
    id: string;
    studyId: string | null;
    code: string | null;
    name: string;
    section: string | null;
    specimen: string | null;
    notes: string | null;
    sortOrder: number;
  }>;
  cancelledReason: string | null;
  orderedAt: string;
  completedAt: string | null;
  patient: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    primaryIdentifier: { identifierType: string; identifierNumber: string } | null;
  };
  consultation: {
    id: string;
    consultationCode: string;
    specialtyName: string;
    startedAt: string;
  } | null;
  orderedByDoctor: {
    id: string;
    shortCode: string;
    cmpNumber: string;
    fullName: string;
  } | null;
  cie10: { id: string; code: string; description: string } | null;
  createdBy: AppointmentUserSummary | null;
  statusHistory: Array<{
    id: string;
    previousTrayStatus: string | null;
    newTrayStatus: string;
    notes: string | null;
    changedBy: AppointmentUserSummary | null;
    changedAt: string;
  }>;
  attachments: LinkedDocumentSummary[];
  results: Array<{
    id: string;
    resultCode: string;
    status: string;
    isAuthorized: boolean;
    reportTitle: string | null;
    reportContent: string | null;
    summaryText: string | null;
    observations: string | null;
    isCriticalAbnormal: boolean;
    performedAt: string | null;
    authorizedAt: string | null;
    performedBy: AppointmentUserSummary | null;
    authorizedBy: AppointmentUserSummary | null;
    attachments: LinkedDocumentSummary[];
    createdAt: string;
  }>;
}

export interface AncillaryOrdersTrayResponse {
  items: AncillaryOrderRecord[];
  summary: {
    total: number;
    pendingCount: number;
    inProcessCount: number;
    completedCount: number;
    cancelledCount: number;
    byType: {
      LABORATORIO: number;
      ECOGRAFIA: number;
      RADIOGRAFIA: number;
      OTROS: number;
    };
  };
}

export interface PatientClinicalHistoryResponse {
  patient: ConsultationDetailRecord['patient'];
  highlightedAllergies: ConsultationDetailRecord['patient']['highlightedAllergies'];
  antecedents: ConsultationDetailRecord['patient']['antecedents'];
  latestVitalSigns: VitalSignRecord | null;
  authorizedAncillaryResults?: AuthorizedAncillaryResultRecord[];
  previousConsultations: ConsultationDetailRecord[];
}

export const clinicalApi = {
  getLoginCaptcha: () =>
    apiFetch<{
      algorithm: 'SHA-256';
      challenge: string;
      salt: string;
      maxnumber: number;
      signature: string;
      expiresInSeconds: number;
    }>('/auth/captcha'),

  login: (payload: {
    username: string;
    password: string;
    workstationName?: string;
    captchaToken?: string;
    captchaAnswer?: string;
  }) =>
    apiFetch<{ user: AuthUserProfile; session: { id: string; expiresAt: string } }>('/auth/login', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  me: () => apiFetch<{ user: AuthUserProfile; sessionId: string }>('/auth/me'),

  logout: async () => {
    const res = await apiFetch<{ message: string }>('/auth/logout', {
      init: { method: 'POST' },
    });
    setCsrfToken(null);
    return res;
  },

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiFetch<{ message: string }>('/auth/change-password', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listPatients: (params: URLSearchParams) =>
    apiFetch<{
      items: PatientRecord[];
      meta: { totalItems: number; page: number; totalPages: number };
    }>(`/patients?${params.toString()}`),

  getPatient: (id: string) => apiFetch<PatientRecord>(`/patients/${id}`),

  createPatient: (payload: Record<string, unknown>) =>
    apiFetch<PatientRecord>('/patients', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updatePatient: (id: string, payload: Record<string, unknown>) =>
    apiFetch<PatientRecord>(`/patients/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  updatePatientStatus: (id: string, isActive: boolean) =>
    apiFetch<PatientRecord>(`/patients/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify({ isActive }) },
    }),

  addPatientContact: (patientId: string, payload: Record<string, unknown>) =>
    apiFetch(`/patients/${patientId}/contacts`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  addPatientAllergy: (patientId: string, payload: Record<string, unknown>) =>
    apiFetch(`/patients/${patientId}/allergies`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  addPatientMedicalHistory: (patientId: string, payload: Record<string, unknown>) =>
    apiFetch(`/patients/${patientId}/medical-histories`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listSpecialties: (params?: URLSearchParams) =>
    apiFetch<SpecialtyRecord[]>(`/specialties${params ? `?${params.toString()}` : ''}`),

  createSpecialty: (payload: Record<string, unknown>) =>
    apiFetch<SpecialtyRecord>('/specialties', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateSpecialty: (id: string, payload: Record<string, unknown>) =>
    apiFetch<SpecialtyRecord>(`/specialties/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  updateSpecialtyStatus: (id: string, isActive: boolean) =>
    apiFetch<SpecialtyRecord>(`/specialties/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify({ isActive }) },
    }),

  assignSpecialtyDoctors: (id: string, doctorIds: string[]) =>
    apiFetch<SpecialtyRecord>(`/specialties/${id}/doctors`, {
      init: { method: 'PUT', body: JSON.stringify({ doctorIds }) },
    }),

  listDoctors: (params?: URLSearchParams) =>
    apiFetch<{ items: DoctorRecord[]; meta: { totalItems: number } }>(
      `/doctors${params ? `?${params.toString()}` : ''}`,
    ),

  createDoctor: (payload: Record<string, unknown>) =>
    apiFetch<DoctorRecord>('/doctors', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateDoctor: (id: string, payload: Record<string, unknown>) =>
    apiFetch<DoctorRecord>(`/doctors/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  updateDoctorStatus: (id: string, isActive: boolean) =>
    apiFetch<DoctorRecord>(`/doctors/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify({ isActive }) },
    }),

  listConsultingRooms: () => apiFetch<ConsultingRoomRecord[]>('/consulting-rooms'),

  createConsultingRoom: (payload: Record<string, unknown>) =>
    apiFetch<ConsultingRoomRecord>('/consulting-rooms', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateConsultingRoomStatus: (id: string, isActive: boolean) =>
    apiFetch<ConsultingRoomRecord>(`/consulting-rooms/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify({ isActive }) },
    }),

  listSchedules: (params?: URLSearchParams) =>
    apiFetch<DoctorScheduleRecord[]>(`/schedules${params ? `?${params.toString()}` : ''}`),

  createSchedule: (payload: Record<string, unknown>) =>
    apiFetch<DoctorScheduleRecord>('/schedules', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  createScheduleBatch: (payload: Record<string, unknown>) =>
    apiFetch<{ createdCount: number; items: DoctorScheduleRecord[] }>('/schedules/batch', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateSchedule: (id: string, payload: Record<string, unknown>) =>
    apiFetch<DoctorScheduleRecord>(`/schedules/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  deactivateSchedule: (id: string) =>
    apiFetch<{ message: string }>(`/schedules/${id}`, {
      init: { method: 'DELETE' },
    }),

  listExceptions: (params?: URLSearchParams) =>
    apiFetch<ScheduleExceptionRecord[]>(
      `/schedules/exceptions${params ? `?${params.toString()}` : ''}`,
    ),

  createException: (payload: Record<string, unknown>) =>
    apiFetch<ScheduleExceptionRecord>('/schedules/exceptions', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  deactivateException: (id: string) =>
    apiFetch<{ message: string }>(`/schedules/exceptions/${id}/deactivate`, {
      init: { method: 'PATCH' },
    }),

  listHolidays: () => apiFetch<HolidayRecord[]>('/schedules/holidays'),

  createHoliday: (payload: Record<string, unknown>) =>
    apiFetch<HolidayRecord>('/schedules/holidays', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateHoliday: (id: string, payload: Record<string, unknown>) =>
    apiFetch<HolidayRecord>(`/schedules/holidays/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  getAvailability: (doctorId: string, date: string, specialtyId?: string) => {
    const params = new URLSearchParams({ doctorId, date });
    if (specialtyId) params.set('specialtyId', specialtyId);
    return apiFetch<DailyAvailabilityResponse>(`/schedules/availability?${params.toString()}`);
  },

  listAppointments: (params?: URLSearchParams) =>
    apiFetch<{ items: AppointmentRecord[]; summary: AppointmentSummaryCounts }>(
      `/appointments${params ? `?${params.toString()}` : ''}`,
    ),

  getDailyAppointments: (params: URLSearchParams) =>
    apiFetch<DailyAppointmentsResponse>(`/appointments/daily?${params.toString()}`),

  getWeeklyAppointments: (params: URLSearchParams) =>
    apiFetch<WeeklyAppointmentsResponse>(`/appointments/weekly?${params.toString()}`),

  getAppointmentsByDoctor: (doctorId: string, params?: URLSearchParams) =>
    apiFetch<{ items: AppointmentRecord[]; summary: AppointmentSummaryCounts }>(
      `/appointments/by-doctor/${doctorId}${params ? `?${params.toString()}` : ''}`,
    ),

  getAppointmentsBySpecialty: (specialtyId: string, params?: URLSearchParams) =>
    apiFetch<{ items: AppointmentRecord[]; summary: AppointmentSummaryCounts }>(
      `/appointments/by-specialty/${specialtyId}${params ? `?${params.toString()}` : ''}`,
    ),

  getAppointment: (id: string) => apiFetch<AppointmentRecord>(`/appointments/${id}`),

  createAppointment: (payload: Record<string, unknown>) =>
    apiFetch<AppointmentRecord>('/appointments', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  createWalkInAttention: (payload: Record<string, unknown>) =>
    apiFetch<AppointmentRecord>('/appointments/walk-in', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  downloadBlankRecordPdf: (id: string) => apiFetchBlob(`/appointments/${id}/blank-record-pdf`),

  downloadBlankPrescriptionPdf: (id: string) =>
    apiFetchBlob(`/appointments/${id}/blank-prescription-pdf`),

  downloadPatientBlankRecordPdf: (patientId: string) =>
    apiFetchBlob(`/appointments/patient/${patientId}/blank-record-pdf`),

  downloadPatientBlankPrescriptionPdf: (patientId: string) =>
    apiFetchBlob(`/appointments/patient/${patientId}/blank-prescription-pdf`),

  updateAppointment: (id: string, payload: Record<string, unknown>) =>
    apiFetch<AppointmentRecord>(`/appointments/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  cancelAppointment: (id: string, reason: string) =>
    apiFetch<AppointmentRecord>(`/appointments/${id}/cancel`, {
      init: { method: 'POST', body: JSON.stringify({ reason }) },
    }),

  checkInAppointment: (
    id: string,
    payload: { priority?: QueuePriorityType; consultingRoomId?: string; note?: string },
  ) =>
    apiFetch<AppointmentRecord>(`/appointments/${id}/check-in`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  changeAppointmentStatus: (
    id: string,
    payload: {
      status: AgendaAppointmentStatus;
      reason?: string;
      priority?: QueuePriorityType;
      version?: number;
    },
  ) =>
    apiFetch<AppointmentRecord>(`/appointments/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  listWaitingQueue: (params?: URLSearchParams) =>
    apiFetch<WaitingQueueResponse>(`/waiting-queue${params ? `?${params.toString()}` : ''}`),

  completeTriage: (
    id: string,
    payload: {
      weightKg: number;
      heightCm: number;
      temperatureCelsius: number;
      systolicBpMmhg?: number;
      diastolicBpMmhg?: number;
      heartRateBpm?: number;
      respiratoryRateRpm?: number;
      oxygenSaturationPct?: number;
      notes?: string;
    },
  ) =>
    apiFetch<AppointmentRecord>(`/waiting-queue/${id}/complete-triage`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateWaitingQueueEntry: (
    id: string,
    payload: {
      priority?: QueuePriorityType;
      consultingRoomId?: string;
      action?: 'CALL' | 'START_CONSULTATION' | 'COMPLETE' | 'SKIP' | 'CANCEL';
      reason?: string;
    },
  ) =>
    apiFetch<AppointmentRecord>(`/waiting-queue/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  // ==================== MÓDULO MÉDICO (HCE, CATÁLOGOS Y RECETAS) ====================

  getDoctorWorkbench: (params?: URLSearchParams) =>
    apiFetch<DoctorWorkbenchResponse>(
      `/consultations/workbench${params ? `?${params.toString()}` : ''}`,
    ),

  getPatientClinicalHistory: (patientId: string) =>
    apiFetch<PatientClinicalHistoryResponse>(`/consultations/patient-history/${patientId}`),

  startConsultation: (payload: {
    appointmentId: string;
    chiefComplaint?: string;
    illnessDuration?: string;
  }) =>
    apiFetch<ConsultationDetailRecord>('/consultations', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  getConsultation: (id: string) => apiFetch<ConsultationDetailRecord>(`/consultations/${id}`),

  saveConsultationDraft: (id: string, payload: Record<string, unknown>) =>
    apiFetch<ConsultationDetailRecord>(`/consultations/${id}/draft`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  addEvolutionNote: (id: string, content: string) =>
    apiFetch<ConsultationDetailRecord>(`/consultations/${id}/evolution-notes`, {
      init: { method: 'POST', body: JSON.stringify({ content }) },
    }),

  finalizeConsultation: (id: string, draft?: Record<string, unknown>) =>
    apiFetch<ConsultationDetailRecord>(`/consultations/${id}/finalize`, {
      init: { method: 'POST', body: JSON.stringify(draft ? { draft } : {}) },
    }),

  addConsultationAddendum: (id: string, payload: { content: string; reason?: string }) =>
    apiFetch<ConsultationDetailRecord>(`/consultations/${id}/addenda`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  addConsultationRectification: (
    id: string,
    payload: { targetSection: string; reason: string; rectifiedContent: string },
  ) =>
    apiFetch<ConsultationDetailRecord>(`/consultations/${id}/rectifications`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  searchCie10: (q: string, limit = 25) =>
    apiFetch<{ items: Cie10Item[]; totalCatalogCount: number }>(
      `/clinical-catalogs/cie10?q=${encodeURIComponent(q)}&limit=${limit}`,
    ),

  importCie10File: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<{
      imported: number;
      updated: number;
      totalProcessed: number;
      errors: Array<{ rowNumber: number; message: string }>;
    }>('/clinical-catalogs/cie10/import', {
      timeoutMs: 30000,
      init: { method: 'POST', body: formData },
    });
  },

  downloadCie10Template: () => apiFetchBlob('/clinical-catalogs/cie10/template.xlsx'),

  searchMedications: (q: string, limit = 25) =>
    apiFetch<{ items: MedicationCatalogItem[]; totalCatalogCount: number }>(
      `/clinical-catalogs/medications?q=${encodeURIComponent(q)}&limit=${limit}`,
    ),

  createMedication: (payload: Record<string, unknown>) =>
    apiFetch<MedicationCatalogItem>('/clinical-catalogs/medications', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  importMedicationsExcel: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<{
      imported: number;
      updated: number;
      totalProcessed: number;
      errors: Array<{ rowNumber: number; message: string }>;
    }>('/clinical-catalogs/medications/import', {
      timeoutMs: 30000,
      init: { method: 'POST', body: formData },
    });
  },

  downloadMedicationsTemplate: () => apiFetchBlob('/clinical-catalogs/medications/template.xlsx'),

  searchProtocols: (q = '', limit = 12) =>
    apiFetch<{ items: ClinicalProtocolItem[] }>(
      `/clinical-catalogs/protocols?q=${encodeURIComponent(q)}&limit=${limit}`,
    ),

  createProtocol: (payload: Record<string, unknown>) =>
    apiFetch<{ id: string; code: string; name: string; chiefComplaintText: string }>(
      '/clinical-catalogs/protocols',
      {
        init: { method: 'POST', body: JSON.stringify(payload) },
      },
    ),

  markProtocolUsed: (id: string) =>
    apiFetch<{ ok: boolean }>(`/clinical-catalogs/protocols/${id}/use`, {
      init: { method: 'POST' },
    }),

  searchMedicationGroups: (q = '', population = 'ALL') =>
    apiFetch<{ items: MedicationGroupRecord[] }>(
      `/clinical-catalogs/medication-groups?q=${encodeURIComponent(q)}&population=${encodeURIComponent(population)}`,
    ),

  getAncillaryStudyCatalog: (ancillaryType?: string, q = '') => {
    const params = new URLSearchParams();
    if (ancillaryType) params.set('ancillaryType', ancillaryType);
    if (q.trim()) params.set('q', q.trim());
    return apiFetch<AncillaryStudyCatalogResponse>(
      `/clinical-catalogs/ancillary-studies?${params.toString()}`,
    );
  },

  createPrescription: (payload: Record<string, unknown>) =>
    apiFetch<PrescriptionRecord>('/prescriptions', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listPrescriptionsByConsultation: (consultationId: string) =>
    apiFetch<PrescriptionRecord[]>(`/prescriptions/by-consultation/${consultationId}`),

  markPrescriptionPaid: (id: string) =>
    apiFetch<PrescriptionRecord>(`/prescriptions/${id}/mark-paid`, {
      init: { method: 'POST', body: JSON.stringify({}) },
    }),

  dispensePrescription: (id: string, notes?: string) =>
    apiFetch<PrescriptionRecord>(`/prescriptions/${id}/dispense`, {
      init: { method: 'POST', body: JSON.stringify(notes ? { notes } : {}) },
    }),

  downloadPrescriptionPdf: (id: string) => apiFetchBlob(`/prescriptions/${id}/pdf`),

  // ==================== DOCUMENTOS PRIVADOS Y AUXILIARES (LAB / IMÁGENES) ====================

  downloadDocument: (id: string, versionNumber?: number) =>
    apiFetchBlob(
      versionNumber !== undefined
        ? `/documents/${id}/versions/${versionNumber}/download`
        : `/documents/${id}/download`,
    ),

  uploadDocumentVersion: (id: string, file: File, changeNotes?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (changeNotes?.trim()) formData.append('changeNotes', changeNotes.trim());
    return apiFetch<LinkedDocumentSummary>(`/documents/${id}/versions`, {
      timeoutMs: 30000,
      init: { method: 'POST', body: formData },
    });
  },

  deleteDocument: (id: string, reason: string) =>
    apiFetch<{ id: string; status: string }>(`/documents/${id}`, {
      init: { method: 'DELETE', body: JSON.stringify({ reason }) },
    }),

  listAncillaryOrders: (params?: URLSearchParams) =>
    apiFetch<AncillaryOrdersTrayResponse>(
      `/ancillary/orders${params ? `?${params.toString()}` : ''}`,
    ),

  getAncillaryOrder: (id: string) => apiFetch<AncillaryOrderRecord>(`/ancillary/orders/${id}`),

  createAncillaryOrder: (payload: Record<string, unknown>) =>
    apiFetch<AncillaryOrderRecord>('/ancillary/orders', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  changeAncillaryOrderStatus: (id: string, payload: { status: string; notes?: string }) =>
    apiFetch<AncillaryOrderRecord>(`/ancillary/orders/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  uploadOrderAttachments: (orderId: string, files: File[], titlePrefix?: string) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    if (titlePrefix?.trim()) formData.append('titlePrefix', titlePrefix.trim());
    return apiFetch<{ orderId: string; uploadedCount: number; documents: LinkedDocumentSummary[] }>(
      `/ancillary/orders/${orderId}/attachments`,
      { timeoutMs: 30000, init: { method: 'POST', body: formData } },
    );
  },

  createAncillaryResult: (orderId: string, payload: Record<string, unknown>) =>
    apiFetch<AncillaryOrderRecord>(`/ancillary/orders/${orderId}/results`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  uploadResultAttachments: (resultId: string, files: File[], titlePrefix?: string) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    if (titlePrefix?.trim()) formData.append('titlePrefix', titlePrefix.trim());
    return apiFetch<{ resultId: string; uploadedCount: number }>(
      `/ancillary/results/${resultId}/attachments`,
      { timeoutMs: 30000, init: { method: 'POST', body: formData } },
    );
  },

  authorizeAncillaryResult: (
    resultId: string,
    payload: { observations?: string; markOrderCompleted?: boolean } = {},
  ) =>
    apiFetch<AncillaryOrderRecord>(`/ancillary/results/${resultId}/authorize`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  // ==================== CAJA, PAGOS, CIERRES Y REPORTES (PEN) ====================

  listPaymentMethods: () => apiFetch<{ items: PaymentMethodItem[] }>('/cash/payment-methods'),

  listCashRegisters: () => apiFetch<{ items: CashRegisterItem[] }>('/cash/registers'),

  listTariff: (params?: URLSearchParams) =>
    apiFetch<{ items: TariffServiceItem[] }>(
      `/cash/tariff${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  createTariff: (payload: Record<string, unknown>) =>
    apiFetch<TariffServiceItem>('/cash/tariff', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateTariff: (id: string, payload: Record<string, unknown>) =>
    apiFetch<TariffServiceItem>(`/cash/tariff/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  listCashClosures: (params?: URLSearchParams) =>
    apiFetch<{ items: CashClosureSummary[] }>(
      `/cash/closures${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  openCashClosure: (payload: {
    cashRegisterId: string;
    openingBalancePen: string;
    notes?: string;
  }) =>
    apiFetch<CashClosureSummary>('/cash/closures/open', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  getCashClosure: (id: string) => apiFetch<CashClosureDetail>(`/cash/closures/${id}`),

  createCashMovement: (
    closureId: string,
    payload: {
      movementType: 'EXPENSE_OUTFLOW' | 'MANUAL_ADJUSTMENT';
      direction?: 'INFLOW' | 'OUTFLOW';
      amountPen: string;
      description: string;
    },
  ) =>
    apiFetch<CashMovementItem & { expectedCashPen: string }>(
      `/cash/closures/${closureId}/movements`,
      {
        init: { method: 'POST', body: JSON.stringify(payload) },
      },
    ),

  closeCashClosure: (closureId: string, payload: { countedCashPen: string; notes?: string }) =>
    apiFetch<CashClosureDetail>(`/cash/closures/${closureId}/close`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  lookupAttentionForCash: (code: string) =>
    apiFetch<CashAttentionLookupResult>(
      `/cash/lookup-attention?code=${encodeURIComponent(code.trim())}`,
    ),

  listReadyToCharge: () =>
    apiFetch<{ items: ReadyToChargeItem[] }>('/cash/ready-to-charge'),

  listObligations: (params?: URLSearchParams) =>
    apiFetch<{ items: FinancialObligationItem[] }>(
      `/cash/obligations${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  getObligation: (id: string) => apiFetch<FinancialObligationItem>(`/cash/obligations/${id}`),

  createAppointmentObligation: (payload: Record<string, unknown>) =>
    apiFetch<FinancialObligationItem>('/cash/obligations/appointment', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  createDirectSaleObligation: (payload: Record<string, unknown>) =>
    apiFetch<FinancialObligationItem>('/cash/obligations/direct-sale', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  applyObligationDiscount: (
    obligationId: string,
    payload: { discountPen: string; discountReason: string },
  ) =>
    apiFetch<FinancialObligationItem>(`/cash/obligations/${obligationId}/discount`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  cancelObligation: (obligationId: string, reason: string) =>
    apiFetch<FinancialObligationItem>(`/cash/obligations/${obligationId}/cancel`, {
      init: { method: 'POST', body: JSON.stringify({ reason }) },
    }),

  payObligation: (
    obligationId: string,
    payload: {
      cashClosureId?: string;
      idempotencyKey?: string;
      receiptType?: 'NOTA_VENTA' | 'BOLETA' | 'FACTURA';
      payerDocumentType?: 'DNI' | 'CARNET_EXTRANJERIA' | 'PASSPORT' | 'PTP_CPP';
      payerDocumentNumber?: string;
      payerName?: string;
      payerAddress?: string;
      payerEmail?: string;
      legs: Array<{
        paymentMethodCode: string;
        amountPen: string;
        externalReference?: string;
      }>;
      notes?: string;
    },
  ) =>
    apiFetch<{
      idempotentReplay: boolean;
      paymentGroupCode: string | null;
      obligation: FinancialObligationItem;
      payments: PaymentRecordItem[];
    }>(`/cash/obligations/${obligationId}/pay`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  retryElectronicBilling: (paymentId: string) =>
    apiFetch<PaymentRecordItem>(`/cash/payments/${paymentId}/retry-electronic-billing`, {
      init: { method: 'POST' },
    }),

  lookupDni: (dni: string) =>
    apiFetch<DniLookupResult>(`/lookup/dni/${encodeURIComponent(dni.trim())}`),

  lookupRuc: (ruc: string) =>
    apiFetch<RucLookupResult>(`/lookup/ruc/${encodeURIComponent(ruc.trim())}`),

  getBillingStatus: () => apiFetch<BillingStatusResult>('/billing/status'),

  listPayments: (params?: URLSearchParams) =>
    apiFetch<{ items: PaymentRecordItem[] }>(
      `/cash/payments${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  voidPayment: (paymentId: string, reason: string) =>
    apiFetch<PaymentRecordItem>(`/cash/payments/${paymentId}/void`, {
      init: { method: 'POST', body: JSON.stringify({ reason }) },
    }),

  refundPayment: (
    paymentId: string,
    payload: { amountPen: string; reason: string; cashClosureId?: string },
  ) =>
    apiFetch<PaymentRecordItem>(`/cash/payments/${paymentId}/refund`, {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listDoctorSettlements: (params?: URLSearchParams) =>
    apiFetch<{ items: DoctorSettlementItem[] }>(
      `/cash/settlements${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  createDoctorSettlement: (payload: {
    doctorId: string;
    periodStart: string;
    periodEnd: string;
    retentionsPen?: string;
    notes?: string;
  }) =>
    apiFetch<DoctorSettlementItem>('/cash/settlements', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateDoctorSettlementStatus: (
    settlementId: string,
    payload: { status: 'APPROVED' | 'PAID' | 'CANCELLED'; notes?: string },
  ) =>
    apiFetch<DoctorSettlementItem>(`/cash/settlements/${settlementId}/status`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  reportDailyIncome: (params: URLSearchParams) =>
    apiFetch<DailyIncomeReport>(`/cash/reports/daily-income?${params.toString()}`),

  reportIncomeByMethod: (params: URLSearchParams) =>
    apiFetch<IncomeByMethodReport>(`/cash/reports/income-by-method?${params.toString()}`),

  reportDoctorProduction: (params: URLSearchParams) =>
    apiFetch<DoctorProductionReport>(`/cash/reports/doctor-production?${params.toString()}`),

  reportTopServices: (params: URLSearchParams) =>
    apiFetch<TopServicesReport>(`/cash/reports/top-services?${params.toString()}`),

  reportPendingPayments: (params: URLSearchParams) =>
    apiFetch<PendingPaymentsReport>(`/cash/reports/pending-payments?${params.toString()}`),

  reportCashClosures: (params: URLSearchParams) =>
    apiFetch<CashClosuresReport>(`/cash/reports/cash-closures?${params.toString()}`),

  reportCashDifferences: (params: URLSearchParams) =>
    apiFetch<CashDifferencesReport>(`/cash/reports/cash-differences?${params.toString()}`),

  reportUnsettledFees: (params: URLSearchParams) =>
    apiFetch<UnsettledFeesReport>(`/cash/reports/unsettled-fees?${params.toString()}`),

  // ==================== SESIONES, RECUPERACIÓN, USUARIOS, ROLES, PERMISOS, AUDITORÍA ====================

  listOwnSessions: () => apiFetch<UserSessionRecord[]>('/auth/sessions'),

  logoutAll: () =>
    apiFetch<{ message: string; revokedCount?: number }>('/auth/logout-all', {
      init: { method: 'POST' },
    }),

  revokeSession: (sessionId: string) =>
    apiFetch<{ message: string }>(`/auth/sessions/${sessionId}`, {
      init: { method: 'DELETE' },
    }),

  requestRecovery: (payload: { usernameOrEmail: string; reason?: string }) =>
    apiFetch<{ message: string }>('/auth/recovery/request', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listRecoveryRequests: () => apiFetch<RecoveryRequestRecord[]>('/auth/recovery/requests'),

  adminIssueRecovery: (payload: { userId: string; reason: string }) =>
    apiFetch<{
      requestId: string;
      recoveryCode: string;
      expiresAt: string;
      user: { id: string; username: string };
    }>('/auth/recovery/admin-issue', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  completeRecovery: (payload: { username: string; recoveryCode: string; newPassword: string }) =>
    apiFetch<{ message: string }>('/auth/recovery/complete', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listUsers: (params?: URLSearchParams) =>
    apiFetch<{ items: AdminUserRecord[]; meta: PaginationMeta }>(
      `/users${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  createUser: (payload: Record<string, unknown>) =>
    apiFetch<AdminUserRecord>('/users', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateUser: (id: string, payload: Record<string, unknown>) =>
    apiFetch<AdminUserRecord>(`/users/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  updateUserStatus: (
    id: string,
    payload: { status: 'ACTIVE' | 'INACTIVE' | 'LOCKED'; reason?: string },
  ) =>
    apiFetch<AdminUserRecord>(`/users/${id}/status`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  assignUserRoles: (id: string, roleCodes: string[]) =>
    apiFetch<AdminUserRecord>(`/users/${id}/roles`, {
      init: { method: 'PUT', body: JSON.stringify({ roleCodes }) },
    }),

  listUserSessions: (userId: string) => apiFetch<UserSessionRecord[]>(`/users/${userId}/sessions`),

  listRoles: () => apiFetch<RoleRecord[]>('/roles'),

  createRole: (payload: {
    code: string;
    name: string;
    description?: string;
    permissionCodes?: string[];
  }) =>
    apiFetch<RoleRecord>('/roles', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  updateRole: (id: string, payload: { name?: string; description?: string; isActive?: boolean }) =>
    apiFetch<RoleRecord>(`/roles/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  updateRolePermissions: (id: string, permissionCodes: string[]) =>
    apiFetch<RoleRecord>(`/roles/${id}/permissions`, {
      init: { method: 'PUT', body: JSON.stringify({ permissionCodes }) },
    }),

  listPermissions: (moduleFilter?: string) =>
    apiFetch<PermissionRecord[]>(
      `/permissions${moduleFilter ? `?module=${encodeURIComponent(moduleFilter)}` : ''}`,
    ),

  createPermission: (payload: {
    code: string;
    module: string;
    action: string;
    description?: string;
  }) =>
    apiFetch<PermissionRecord>('/permissions', {
      init: { method: 'POST', body: JSON.stringify(payload) },
    }),

  listAuditLogs: (params?: URLSearchParams) =>
    apiFetch<{ items: AuditLogRecord[]; meta: PaginationMeta }>(
      `/audit-logs${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  // ==================== DOCUMENTOS, RECETAS GLOBALES, CIE-10 & CONFIGURACIÓN ====================

  listDocuments: (params?: URLSearchParams) =>
    apiFetch<ClinicalDocumentRecord[]>(
      `/documents${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  getDocument: (id: string) => apiFetch<ClinicalDocumentRecord>(`/documents/${id}`),

  uploadDocument: (formData: FormData) =>
    apiFetch<ClinicalDocumentRecord>('/documents/upload', {
      timeoutMs: 30000,
      init: { method: 'POST', body: formData },
    }),

  verifyDocumentIntegrity: (id: string) =>
    apiFetch<{
      documentId: string;
      documentCode: string;
      expectedSha256: string;
      actualSha256: string;
      matches: boolean;
      sizeBytes: number;
    }>(`/documents/${id}/verify-integrity`),

  listPrescriptions: (params?: URLSearchParams) =>
    apiFetch<{ items: PrescriptionRecord[]; meta: PaginationMeta }>(
      `/prescriptions${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  getSystemConfig: () => apiFetch<SystemConfigRecord>('/system-config'),

  updateSystemConfig: (payload: {
    clinicName: string;
    clinicLegalName?: string;
    clinicTradeName?: string;
    clinicSubtitle?: string;
    clinicTaglineVariant?: 'tagline' | 'health' | 'custom';
    clinicEstablishedLabel?: string;
    clinicRuc?: string;
    clinicAddress?: string;
    clinicUbigeo?: string;
    clinicPhone?: string;
    clinicWhatsapp?: string;
    clinicEmail?: string;
    clinicBankAccounts?: string;
    clinicReceiptFooter?: string;
    receiptSeriesNotaVenta?: string;
    receiptSeriesBoleta?: string;
    receiptSeriesFactura?: string;
    electronicBillingMode?: 'INTERNAL' | 'TEST' | 'PRODUCTION';
    electronicBillingProvider?: string;
    electronicBillingBaseUrl?: string;
    electronicBillingBranchId?: string;
    electronicBillingSellerUserId?: string;
    electronicBillingSendNotaVenta?: 'true' | 'false';
  }) =>
    apiFetch<SystemConfigRecord>('/system-config', {
      init: { method: 'PUT', body: JSON.stringify(payload) },
    }),

  // ==================== SOPORTE TÉCNICO ====================

  createSupportTicket: (formData: FormData) =>
    apiFetch<SupportTicketItem>('/support/tickets', {
      timeoutMs: 30000,
      init: { method: 'POST', body: formData },
    }),

  listSupportTickets: (params?: URLSearchParams) =>
    apiFetch<{ items: SupportTicketItem[] }>(
      `/support/tickets${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  listMySupportTickets: () => apiFetch<{ items: SupportTicketItem[] }>('/support/tickets/mine'),

  updateSupportTicket: (
    id: string,
    payload: { status?: SupportTicketItem['status']; adminNotes?: string },
  ) =>
    apiFetch<SupportTicketItem>(`/support/tickets/${id}`, {
      init: { method: 'PATCH', body: JSON.stringify(payload) },
    }),

  getSupportTicketScreenshotUrl: (id: string) => `/api/v1/support/tickets/${id}/screenshot`,
};

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface UserSessionRecord {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  workstationName: string | null;
  issuedAt: string;
  expiresAt: string;
  lastActivityAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
}

export interface RecoveryRequestRecord {
  id: string;
  status: string;
  reason: string | null;
  expiresAt: string;
  createdAt: string;
  user: { id: string; username: string; firstName: string; lastName: string };
}

export interface AdminUserRecord {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'PENDING_PASSWORD_CHANGE' | string;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: Array<{ id: string; code: string; name: string }>;
}

export interface PermissionRecord {
  id: string;
  code: string;
  module: string;
  action: string;
  description: string | null;
}

export interface RoleRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  permissions: PermissionRecord[];
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entityName: string;
  entityId: string | null;
  outcome: string;
  ipAddress: string | null;
  occurredAt: string;
  previousValues: unknown;
  newValues: unknown;
  metadata: unknown;
  actorUser: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface ClinicalDocumentRecord {
  id: string;
  documentCode: string;
  patientId: string | null;
  documentType: string;
  title: string;
  description: string | null;
  status: string;
  issuedAt: string;
  isConfidential: boolean;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  currentVersionNumber: number;
  uploadedBy: { id: string; username: string; fullName: string } | null;
  versions: Array<{
    versionNumber: number;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    changeNotes: string | null;
    createdAt: string;
  }>;
  relations: Array<{
    id: string;
    targetType: string;
    patientId: string | null;
    consultationId: string | null;
    ancillaryOrderId: string | null;
    relationRole: string;
  }>;
}

export interface SystemConfigRecord {
  clinicName: string;
  clinicLegalName?: string | null;
  clinicTradeName?: string | null;
  clinicSubtitle: string;
  clinicTaglineVariant: 'tagline' | 'health' | 'custom';
  clinicEstablishedLabel: string;
  clinicRuc: string | null;
  clinicAddress: string | null;
  clinicUbigeo?: string | null;
  clinicPhone: string | null;
  clinicWhatsapp: string | null;
  clinicEmail: string | null;
  clinicBankAccounts?: string | null;
  clinicReceiptFooter?: string | null;
  receiptSeriesNotaVenta?: string;
  receiptSeriesBoleta?: string;
  receiptSeriesFactura?: string;
  electronicBillingMode?: 'INTERNAL' | 'TEST' | 'PRODUCTION';
  electronicBillingProvider?: string;
  electronicBillingBaseUrl?: string;
  electronicBillingBranchId?: string;
  electronicBillingSellerUserId?: string;
  electronicBillingSendNotaVenta?: 'true' | 'false';
  regionalTimezone: string;
  regionalCurrency: string;
  regionalLocale: string;
  schemaVersion: string;
  updatedAt: string | null;
}

export interface DniLookupResult {
  found: boolean;
  source: 'local_patient' | 'cache' | 'reniec_api';
  existsAsPatient: boolean;
  patientId: string | null;
  data: {
    dni: string;
    nombres: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    nombreCompleto: string;
    fechaNacimiento: string | null;
    sexo: 'MALE' | 'FEMALE' | null;
  } | null;
}

export interface RucLookupResult {
  found: boolean;
  source: 'cache' | 'sunat_api';
  data: {
    ruc: string;
    razonSocial: string;
    nombreComercial: string | null;
    direccion: string;
    ubigeo: string | null;
    departamento: string | null;
    provincia: string | null;
    distrito: string | null;
    estado: string;
    condicion: string;
  } | null;
}

export interface BillingStatusResult {
  identityLookup: {
    enabled: boolean;
    configured: boolean;
    provider: string;
    timeoutMs: number;
    missingVariables: string[];
  };
  electronicBilling: {
    enabled: boolean;
    configured: boolean;
    provider: string;
    environment: 'prueba' | 'produccion';
    sendNotaVenta: boolean;
    branchId: number;
    sellerUserId: number;
    baseUrl: string;
    missingVariables: string[];
  };
}

export interface PaymentMethodItem {
  id: string;
  code: string;
  name: string;
  requiresReference: boolean;
  isCashPhysical: boolean;
  isActive: boolean;
}

export interface CashRegisterItem {
  id: string;
  code: string;
  name: string;
  location: string | null;
  status: 'OPEN' | 'CLOSED' | string;
  activeClosure: {
    id: string;
    closureNumber: string;
    status: string;
    openedAt: string;
    openingBalancePen: string;
    expectedCashPen: string;
    totalNonCashPen: string;
    openedBy: { id: string; username: string; firstName: string; lastName: string };
  } | null;
}

export interface CashClosureSummary {
  id: string;
  closureNumber: string;
  status: 'OPEN' | 'CLOSED' | 'AUDITED' | string;
  cashRegister: { id: string; code: string; name: string };
  openedBy: { id: string; username: string; firstName: string; lastName: string };
  closedBy: { id: string; username: string; firstName: string; lastName: string } | null;
  openedAt: string;
  closedAt: string | null;
  openingBalancePen: string;
  expectedCashPen: string;
  countedCashPen: string | null;
  differencePen: string | null;
  totalNonCashPen: string;
  currency: string;
  notes: string | null;
}

export interface CashMovementItem {
  id: string;
  movementType: string;
  direction: 'INFLOW' | 'OUTFLOW' | string;
  amountPen: string;
  description: string;
  paymentId?: string | null;
  occurredAt: string;
  recordedBy?: { id: string; username: string; firstName: string; lastName: string };
}

export interface CashClosureDetail extends CashClosureSummary {
  methodBreakdown: Array<{
    paymentMethodCode: string;
    paymentMethodName: string;
    isCashPhysical: boolean;
    paymentCount: number;
    grossAmountPen: string;
    refundedAmountPen: string;
    netAmountPen: string;
  }>;
  movements: CashMovementItem[];
}

export interface TariffServiceItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  serviceType: string;
  specialty: { id: string; code: string; name: string } | null;
  basePricePen: string;
  currency: string;
  taxAffectation: string;
  defaultDoctorFeePct: string;
  isActive: boolean;
}

export interface FinancialObligationItem {
  id: string;
  obligationCode: string | null;
  originType: string;
  obligationStatus: 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED' | string;
  appointment: {
    id: string;
    appointmentCode: string;
    startsAt: string;
    clinicalStatus: string;
  } | null;
  patient: {
    id: string;
    medicalRecordNumber: string;
    firstName: string;
    lastName: string;
  } | null;
  performingDoctor: {
    id: string;
    shortCode: string;
    fullName: string;
  } | null;
  service: { id: string; code: string; name: string; serviceType: string };
  quantity: number;
  unitPricePen: string;
  discountPen: string;
  discountReason: string | null;
  subtotalPen: string;
  paidAmountPen: string;
  pendingAmountPen: string;
  currency: string;
  notes: string | null;
  cancelledReason: string | null;
  createdAt: string;
  allocations: Array<{
    allocationId: string;
    allocatedAmountPen: string;
    refundedAmountPen: string;
    doctorFeeAmountPen: string;
    refundedDoctorFeePen: string;
    payment: {
      id: string;
      paymentNumber: string;
      paymentGroupCode: string | null;
      status: string;
      totalAmountPen: string;
      refundedAmountPen: string;
      paidAt: string;
      paymentMethodCode: string;
      paymentMethodName: string;
    };
  }>;
}

export interface CashAttentionLookupResult {
  matchedBy: 'APPOINTMENT_CODE' | 'TICKET_NUMBER' | 'MEDICAL_RECORD' | 'DOCUMENT_NUMBER';
  patient: {
    id: string;
    medicalRecordNumber: string;
    fullName: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
    biologicalSex: string;
    phone: string | null;
    primaryIdentifier: { identifierType: string; identifierNumber: string } | null;
  };
  appointment: {
    id: string;
    appointmentCode: string;
    ticketNumber: string | null;
    startsAt: string;
    status: string;
    specialty: { id: string; code: string; name: string };
    doctor: { id: string; shortCode: string; cmpNumber: string; fullName: string };
  } | null;
  suggestedService: {
    id: string;
    code: string;
    name: string;
    basePricePen: string;
    taxAffectation: string;
  } | null;
  pendingObligations: FinancialObligationItem[];
  ancillaryOrders?: Array<{
    id: string;
    orderNumber: string;
    ancillaryType: string;
    requestedStudyName: string;
    status: string;
    studyLines: Array<{ id: string; name: string; section: string | null }>;
  }>;
  prescriptions?: Array<{
    id: string;
    prescriptionNumber: string;
    pharmacyPaymentStatus: 'PENDING_PAYMENT' | 'PAID_READY' | 'DISPENSED';
    issuedAt: string;
    estimatedTotalPen?: string | null;
    items: Array<{
      id: string;
      name: string;
      concentration: string | null;
      totalQuantity: number;
      quantityUnit: string;
      unitPricePen?: string | null;
      lineTotalPen?: string | null;
    }>;
  }>;
}

export interface ReadyToChargeItem {
  consultationId: string;
  appointmentCode: string;
  patientId: string;
  patientFullName: string;
  medicalRecordNumber: string;
  dni: string | null;
  specialtyName: string;
  doctorName: string;
  isFinalized: boolean;
  labOrdersCount: number;
  prescriptionCount: number;
  latestPrescriptionId: string | null;
  latestPrescriptionNumber: string | null;
  readyAt: string;
}

export interface PaymentRecordItem {
  id: string;
  paymentNumber: string;
  paymentGroupCode: string | null;
  idempotencyKey: string | null;
  patientId: string;
  cashRegisterId: string;
  cashClosureId: string;
  status: string;
  paymentMethodCode: string;
  paymentMethodName: string;
  isCashPhysical: boolean;
  subtotalPen?: string;
  discountPen?: string;
  taxPen?: string;
  totalAmountPen: string;
  refundedAmountPen: string;
  netAmountPen: string;
  currency: string;
  externalReference: string | null;
  payerDocumentNumber?: string | null;
  payerName?: string | null;
  payerAddress?: string | null;
  payerEmail?: string | null;
  receiptType?: 'NOTA_VENTA' | 'BOLETA' | 'FACTURA';
  receiptSeries?: string | null;
  receiptCorrelative?: number | null;
  receiptDisplayNumber?: string;
  billingMode?: 'INTERNAL' | 'ELECTRONIC';
  externalProvider?: string | null;
  externalCpeStatus?:
    | 'NOT_APPLICABLE'
    | 'PENDING'
    | 'SENT'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'ERROR'
    | 'VOIDED';
  externalSeriesNumber?: string | null;
  sunatPdfUrl?: string | null;
  sunatTicketPdfUrl?: string | null;
  sunatXmlUrl?: string | null;
  sunatCdrUrl?: string | null;
  minioPdfKey?: string | null;
  minioXmlKey?: string | null;
  minioCdrKey?: string | null;
  externalErrorMessage?: string | null;
  externalSentAt?: string | null;
  paidAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  refundedAt: string | null;
  refundReason: string | null;
  notes: string | null;
  patient?: { id: string; medicalRecordNumber: string; firstName: string; lastName: string };
  cashier?: { id: string; username: string; firstName: string; lastName: string };
  allocations?: Array<{
    id: string;
    serviceId: string;
    serviceCode?: string | null;
    serviceName?: string | null;
    taxAffectation?: string | null;
    quantity?: number;
    allocatedAmountPen: string;
  }>;
}

export interface DoctorSettlementItem {
  id: string;
  settlementNumber: string;
  doctor: { id: string; shortCode: string; cmpNumber: string; fullName: string };
  periodStart: string;
  periodEnd: string;
  status: 'DRAFT' | 'APPROVED' | 'PAID' | 'CANCELLED' | string;
  grossProducedPen: string;
  grossFeePen: string;
  retentionsPen: string;
  netPayablePen: string;
  currency: string;
  approvedAt: string | null;
  paidAt: string | null;
  notes: string | null;
  allocationCount: number;
  createdAt: string;
}

export interface DailyIncomeReport {
  currency: string;
  summary: {
    totalPayments: number;
    grossIncomePen: string;
    refundedPen: string;
    netIncomePen: string;
  };
  items: Array<{
    date: string;
    paymentCount: number;
    grossIncomePen: string;
    refundedPen: string;
    netIncomePen: string;
    cashNetPen: string;
    nonCashNetPen: string;
  }>;
}

export interface IncomeByMethodReport {
  currency: string;
  summary: { grossIncomePen: string; refundedPen: string; netIncomePen: string };
  items: Array<{
    paymentMethodCode: string;
    paymentMethodName: string;
    isCashPhysical: boolean;
    paymentCount: number;
    grossIncomePen: string;
    refundedPen: string;
    netIncomePen: string;
  }>;
}

export interface DoctorProductionReport {
  currency: string;
  items: Array<{
    doctorId: string;
    shortCode: string;
    cmpNumber: string;
    doctorName: string;
    serviceCount: number;
    allocationCount: number;
    grossProducedPen: string;
    netProducedPen: string;
    doctorFeePen: string;
    settledFeePen: string;
    unsettledFeePen: string;
  }>;
}

export interface TopServicesReport {
  currency: string;
  items: Array<{
    serviceId: string;
    code: string;
    name: string;
    serviceType: string;
    usageCount: number;
    totalQuantity: number;
    billedAmountPen: string;
    collectedAmountPen: string;
  }>;
}

export interface PendingPaymentsReport {
  currency: string;
  summary: { pendingCount: number; totalPendingPen: string };
  items: Array<{
    obligationId: string;
    obligationCode: string | null;
    originType: string;
    obligationStatus: string;
    createdAt: string;
    patient: { id: string; medicalRecordNumber: string; fullName: string } | null;
    doctorName: string | null;
    serviceCode: string;
    serviceName: string;
    subtotalPen: string;
    paidAmountPen: string;
    pendingAmountPen: string;
  }>;
}

export interface CashClosuresReport {
  currency: string;
  summary: { closureCount: number; totalExpectedCashPen: string; totalNonCashPen: string };
  items: Array<{
    id: string;
    closureNumber: string;
    status: string;
    cashRegisterCode: string;
    cashRegisterName: string;
    openedAt: string;
    closedAt: string | null;
    openedByName: string;
    closedByName: string | null;
    openingBalancePen: string;
    expectedCashPen: string;
    countedCashPen: string | null;
    differencePen: string | null;
    totalNonCashPen: string;
  }>;
}

export interface CashDifferencesReport {
  currency: string;
  summary: {
    closuresWithDifferences: number;
    totalShortagePen: string;
    totalOveragePen: string;
    netDifferencePen: string;
  };
  items: Array<{
    closureId: string;
    closureNumber: string;
    cashRegisterCode: string;
    closedAt: string | null;
    closedByName: string | null;
    expectedCashPen: string;
    countedCashPen: string;
    differencePen: string;
    classification: 'FALTANTE' | 'SOBRANTE';
    notes: string | null;
  }>;
}

export interface UnsettledFeesReport {
  currency: string;
  summary: { doctorCount: number; totalUnsettledFeesPen: string };
  items: Array<{
    doctorId: string;
    shortCode: string;
    cmpNumber: string;
    doctorName: string;
    allocationCount: number;
    netProducedPen: string;
    unsettledFeePen: string;
  }>;
}

export interface SupportTicketItem {
  id: string;
  ticketCode: string;
  reporterUserId: string | null;
  reporterName: string | null;
  reporterRole: string | null;
  category: 'ERROR_SISTEMA' | 'ERROR_COBRO' | 'ERROR_CLINICO' | 'SUGERENCIA' | 'OTRO';
  priority: 'ALTA' | 'MEDIA' | 'BAJA';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  pageUrl: string;
  userAgent: string | null;
  description: string;
  hasScreenshot: boolean;
  screenshotMimeType: string | null;
  screenshotOriginalName: string | null;
  screenshotSizeBytes: number | null;
  adminNotes: string | null;
  resolvedByUserId: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
