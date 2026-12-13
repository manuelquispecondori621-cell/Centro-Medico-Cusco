import { BadRequestException } from '@nestjs/common';
import { DiagnosisType } from '@prisma/client';

/**
 * Calcula matemáticamente el Índice de Masa Corporal (kg/m²) sin emitir
 * interpretaciones diagnósticas ni recomendaciones clínicas automáticas.
 */
export function calculateBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined,
): number | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    heightCm === null ||
    heightCm === undefined ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }

  const heightMeters = heightCm / 100;
  return Number((weightKg / (heightMeters * heightMeters)).toFixed(2));
}

const DIAGNOSIS_TYPE_MAP: Record<string, DiagnosisType> = {
  PRESUNTIVO: DiagnosisType.PRESUMPTIVE,
  PRESUMPTIVE: DiagnosisType.PRESUMPTIVE,
  DEFINITIVO: DiagnosisType.DEFINITIVE,
  DEFINITIVE: DiagnosisType.DEFINITIVE,
  REPETITIVO: DiagnosisType.REPEATED,
  REPEATED: DiagnosisType.REPEATED,
};

const DIAGNOSIS_TYPE_LABELS: Record<DiagnosisType, string> = {
  [DiagnosisType.PRESUMPTIVE]: 'Presuntivo',
  [DiagnosisType.DEFINITIVE]: 'Definitivo',
  [DiagnosisType.REPEATED]: 'Repetitivo',
};

export function parseDiagnosisTypeInput(raw: string): DiagnosisType {
  const normalized = raw.trim().toUpperCase();
  const mapped = DIAGNOSIS_TYPE_MAP[normalized];
  if (!mapped) {
    throw new BadRequestException(
      `Tipo de diagnóstico inválido '${raw}'. Valores permitidos: PRESUNTIVO, DEFINITIVO, REPETITIVO`,
    );
  }
  return mapped;
}

export function toDiagnosisTypeLabel(type: DiagnosisType): string {
  return DIAGNOSIS_TYPE_LABELS[type];
}

export const RECTIFIABLE_CONSULTATION_SECTIONS = [
  'CHIEF_COMPLAINT',
  'ANAMNESIS',
  'PHYSICAL_EXAM',
  'ASSESSMENT',
  'CLINICAL_PLAN',
  'EVOLUTION',
  'SOAP_SUBJECTIVE',
  'SOAP_OBJECTIVE',
  'SOAP_ASSESSMENT',
  'SOAP_PLAN',
  'RECOMMENDATIONS',
  'DIAGNOSES',
  'VITAL_SIGNS',
  'GENERAL',
] as const;

export type RectifiableConsultationSection = (typeof RECTIFIABLE_CONSULTATION_SECTIONS)[number];
