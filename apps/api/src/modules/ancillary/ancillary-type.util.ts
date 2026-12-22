import { BadRequestException } from '@nestjs/common';
import { AncillaryCategory, AncillaryOrderStatus } from '@prisma/client';

export const ANCILLARY_STUDY_TYPES = [
  'LABORATORIO',
  'ECOGRAFIA',
  'RADIOGRAFIA',
  'TOMOGRAFIA',
  'RESONANCIA',
  'CARDIOLOGIA',
  'ENDOSCOPIA',
  'ANATOMIA_PATOLOGICA',
  'PROCEDIMIENTOS',
  'OTROS',
] as const;

export type AncillaryStudyType = (typeof ANCILLARY_STUDY_TYPES)[number];

export const ANCILLARY_TRAY_STATUSES = [
  'PENDIENTE',
  'EN_PROCESO',
  'COMPLETADA',
  'CANCELADA',
] as const;

export type AncillaryTrayStatus = (typeof ANCILLARY_TRAY_STATUSES)[number];

const TYPE_LABELS: Record<AncillaryStudyType, string> = {
  LABORATORIO: 'Laboratorio',
  ECOGRAFIA: 'Ecografía',
  RADIOGRAFIA: 'Radiografía',
  TOMOGRAFIA: 'Tomografía (TAC)',
  RESONANCIA: 'Resonancia (RMN)',
  CARDIOLOGIA: 'Cardiología / EKG',
  ENDOSCOPIA: 'Endoscopía',
  ANATOMIA_PATOLOGICA: 'Anatomía Patológica',
  PROCEDIMIENTOS: 'Procedimientos',
  OTROS: 'Otros',
};

const TYPE_TO_CATEGORY: Record<AncillaryStudyType, AncillaryCategory> = {
  LABORATORIO: AncillaryCategory.LABORATORY,
  ECOGRAFIA: AncillaryCategory.IMAGING,
  RADIOGRAFIA: AncillaryCategory.IMAGING,
  TOMOGRAFIA: AncillaryCategory.IMAGING,
  RESONANCIA: AncillaryCategory.IMAGING,
  CARDIOLOGIA: AncillaryCategory.CARDIOLOGY_TEST,
  ENDOSCOPIA: AncillaryCategory.ENDOSCOPY,
  ANATOMIA_PATOLOGICA: AncillaryCategory.PATHOLOGY,
  PROCEDIMIENTOS: AncillaryCategory.OTHER_DIAGNOSTIC,
  OTROS: AncillaryCategory.OTHER_DIAGNOSTIC,
};

export function parseAncillaryStudyType(raw: string): AncillaryStudyType {
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (normalized === 'LABORATORIO' || normalized === 'LABORATORY') return 'LABORATORIO';
  if (normalized === 'ECOGRAFIA' || normalized === 'ECO') return 'ECOGRAFIA';
  if (normalized === 'RADIOGRAFIA' || normalized === 'RAYOS_X' || normalized === 'RX') {
    return 'RADIOGRAFIA';
  }
  if (normalized === 'TOMOGRAFIA' || normalized === 'TAC' || normalized === 'TEM') {
    return 'TOMOGRAFIA';
  }
  if (normalized === 'RESONANCIA' || normalized === 'RMN' || normalized === 'RESONANCIA_MAGNETICA') {
    return 'RESONANCIA';
  }
  if (normalized === 'CARDIOLOGIA' || normalized === 'CARDIOLOGY_TEST' || normalized === 'EKG') {
    return 'CARDIOLOGIA';
  }
  if (normalized === 'ENDOSCOPIA' || normalized === 'ENDOSCOPY') return 'ENDOSCOPIA';
  if (
    normalized === 'ANATOMIA_PATOLOGICA' ||
    normalized === 'PATOLOGIA' ||
    normalized === 'PATHOLOGY'
  ) {
    return 'ANATOMIA_PATOLOGICA';
  }
  if (normalized === 'PROCEDIMIENTOS' || normalized === 'PROCEDIMIENTO') return 'PROCEDIMIENTOS';
  if (normalized === 'OTROS' || normalized === 'OTRO' || normalized === 'OTHER_DIAGNOSTIC') {
    return 'OTROS';
  }

  throw new BadRequestException(
    `Tipo de orden auxiliar inválido '${raw}'. Valores permitidos: ${ANCILLARY_STUDY_TYPES.join(', ')}`,
  );
}

export function ancillaryTypeToCategory(type: AncillaryStudyType): AncillaryCategory {
  return TYPE_TO_CATEGORY[type];
}

export function ancillaryTypeToLabel(rawType: string): string {
  const key = rawType as AncillaryStudyType;
  return TYPE_LABELS[key] ?? rawType;
}

export function toTrayStatus(status: AncillaryOrderStatus): AncillaryTrayStatus {
  switch (status) {
    case AncillaryOrderStatus.ORDERED:
    case AncillaryOrderStatus.PAID_READY:
      return 'PENDIENTE';
    case AncillaryOrderStatus.SAMPLE_OR_STUDY_TAKEN:
    case AncillaryOrderStatus.IN_PROCESS:
    case AncillaryOrderStatus.PARTIALLY_REPORTED:
      return 'EN_PROCESO';
    case AncillaryOrderStatus.REPORTED:
      return 'COMPLETADA';
    case AncillaryOrderStatus.CANCELLED:
      return 'CANCELADA';
  }
}

export function dbStatusesForTrayFilter(rawTrayStatus: string): AncillaryOrderStatus[] {
  const norm = rawTrayStatus.trim().toUpperCase();
  switch (norm) {
    case 'PENDIENTE':
    case 'ORDERED':
      return [AncillaryOrderStatus.ORDERED, AncillaryOrderStatus.PAID_READY];
    case 'EN_PROCESO':
    case 'IN_PROCESS':
      return [
        AncillaryOrderStatus.SAMPLE_OR_STUDY_TAKEN,
        AncillaryOrderStatus.IN_PROCESS,
        AncillaryOrderStatus.PARTIALLY_REPORTED,
      ];
    case 'COMPLETADA':
    case 'REPORTED':
      return [AncillaryOrderStatus.REPORTED];
    case 'CANCELADA':
    case 'CANCELLED':
      return [AncillaryOrderStatus.CANCELLED];
    default:
      throw new BadRequestException(
        `Estado de bandeja inválido '${rawTrayStatus}'. Valores permitidos: PENDIENTE, EN_PROCESO, COMPLETADA, CANCELADA`,
      );
  }
}

export function parseOrderStatusInput(raw: string): AncillaryOrderStatus {
  const norm = raw.trim().toUpperCase();
  switch (norm) {
    case 'PENDIENTE':
    case 'ORDERED':
      return AncillaryOrderStatus.ORDERED;
    case 'PAID_READY':
      return AncillaryOrderStatus.PAID_READY;
    case 'SAMPLE_OR_STUDY_TAKEN':
      return AncillaryOrderStatus.SAMPLE_OR_STUDY_TAKEN;
    case 'EN_PROCESO':
    case 'IN_PROCESS':
      return AncillaryOrderStatus.IN_PROCESS;
    case 'PARTIALLY_REPORTED':
      return AncillaryOrderStatus.PARTIALLY_REPORTED;
    case 'COMPLETADA':
    case 'REPORTED':
      return AncillaryOrderStatus.REPORTED;
    case 'CANCELADA':
    case 'CANCELLED':
      return AncillaryOrderStatus.CANCELLED;
    default:
      throw new BadRequestException(
        `Estado de orden auxiliar inválido '${raw}'. Use PENDIENTE, EN_PROCESO, COMPLETADA o CANCELADA`,
      );
  }
}
