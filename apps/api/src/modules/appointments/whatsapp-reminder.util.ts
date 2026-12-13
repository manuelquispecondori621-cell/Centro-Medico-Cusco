import { AppointmentStatus } from '@prisma/client';
import { toLimaParts } from './lima-date.util';

export interface WhatsappReminderPayload {
  eligible: boolean;
  deliveryMode: 'MANUAL_WA_ME_LINK';
  waMeUrl: string | null;
  normalizedPhone: string | null;
  messagePreview: string | null;
  reason: string | null;
  disclaimer: string;
}

const DISCLAIMER =
  'Enlace manual wa.me preparado para envío desde WhatsApp. No existe integración automática ni confirmación de envío.';

export function normalizePeruWhatsappPhone(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('519')) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function buildWhatsappReminderLink(params: {
  appointmentCode: string;
  dbStatus: AppointmentStatus;
  startsAt: Date;
  patientFirstName: string;
  patientWhatsappPhone: string | null;
  patientPhone: string | null;
  patientWhatsappOptIn: boolean;
  doctorFullName: string;
  specialtyName: string;
  consultingRoomName: string | null;
}): WhatsappReminderPayload {
  if (
    params.dbStatus !== AppointmentStatus.SCHEDULED &&
    params.dbStatus !== AppointmentStatus.CONFIRMED
  ) {
    return {
      eligible: false,
      deliveryMode: 'MANUAL_WA_ME_LINK',
      waMeUrl: null,
      normalizedPhone: null,
      messagePreview: null,
      reason: 'Solo se preparan recordatorios WhatsApp para citas en estado PROGRAMADA',
      disclaimer: DISCLAIMER,
    };
  }

  if (!params.patientWhatsappOptIn) {
    return {
      eligible: false,
      deliveryMode: 'MANUAL_WA_ME_LINK',
      waMeUrl: null,
      normalizedPhone: null,
      messagePreview: null,
      reason:
        'El paciente no ha registrado consentimiento (opt-in) para recordatorios por WhatsApp',
      disclaimer: DISCLAIMER,
    };
  }

  const normalizedPhone =
    normalizePeruWhatsappPhone(params.patientWhatsappPhone) ??
    normalizePeruWhatsappPhone(params.patientPhone);

  if (!normalizedPhone) {
    return {
      eligible: false,
      deliveryMode: 'MANUAL_WA_ME_LINK',
      waMeUrl: null,
      normalizedPhone: null,
      messagePreview: null,
      reason: 'El paciente no cuenta con un número de WhatsApp o celular válido registrado',
      disclaimer: DISCLAIMER,
    };
  }

  const lima = toLimaParts(params.startsAt);
  const [yyyy, mm, dd] = lima.dateStr.split('-');
  const formattedDate = `${dd}/${mm}/${yyyy}`;
  const roomFragment = params.consultingRoomName ? ` (${params.consultingRoomName})` : '';

  const message =
    `Hola ${params.patientFirstName}, le recordamos su cita médica (${params.appointmentCode}) ` +
    `el ${formattedDate} a las ${lima.timeStr} hrs ` +
    `en ${params.specialtyName} con Dr(a). ${params.doctorFullName}${roomFragment}. ` +
    `Por favor acuda 15 minutos antes a Recepción con su documento de identidad.`;

  return {
    eligible: true,
    deliveryMode: 'MANUAL_WA_ME_LINK',
    waMeUrl: `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`,
    normalizedPhone,
    messagePreview: message,
    reason: null,
    disclaimer: DISCLAIMER,
  };
}
