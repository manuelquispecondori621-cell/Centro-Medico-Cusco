import { AppointmentStatus } from '@prisma/client';
import {
  canTransitionAgendaStatus,
  parseStatusInputToDb,
  toAgendaStatus,
} from '../appointment-status.util';
import { addDaysToIsoDate, getMondayOfIsoWeek, toLimaParts } from '../lima-date.util';
import { buildWhatsappReminderLink, normalizePeruWhatsappPhone } from '../whatsapp-reminder.util';

describe('Appointments domain utilities', () => {
  it('maps DB statuses to Spanish agenda statuses and enforces valid transitions', () => {
    expect(toAgendaStatus(AppointmentStatus.SCHEDULED)).toBe('PROGRAMADA');
    expect(toAgendaStatus(AppointmentStatus.CHECKED_IN)).toBe('EN_ESPERA');
    expect(toAgendaStatus(AppointmentStatus.IN_CONSULTATION)).toBe('EN_CONSULTA');
    expect(toAgendaStatus(AppointmentStatus.COMPLETED)).toBe('ATENDIDA');
    expect(toAgendaStatus(AppointmentStatus.CANCELLED)).toBe('CANCELADA');
    expect(toAgendaStatus(AppointmentStatus.NO_SHOW)).toBe('NO_ASISTIO');

    expect(parseStatusInputToDb('PROGRAMADA')).toBe(AppointmentStatus.SCHEDULED);
    expect(parseStatusInputToDb('EN_ESPERA')).toBe(AppointmentStatus.CHECKED_IN);
    expect(parseStatusInputToDb('NO_ASISTIO')).toBe(AppointmentStatus.NO_SHOW);

    expect(
      canTransitionAgendaStatus(AppointmentStatus.SCHEDULED, AppointmentStatus.CHECKED_IN),
    ).toBe(true);
    expect(
      canTransitionAgendaStatus(AppointmentStatus.CHECKED_IN, AppointmentStatus.IN_CONSULTATION),
    ).toBe(true);
    expect(
      canTransitionAgendaStatus(AppointmentStatus.IN_CONSULTATION, AppointmentStatus.COMPLETED),
    ).toBe(true);
    expect(
      canTransitionAgendaStatus(AppointmentStatus.SCHEDULED, AppointmentStatus.COMPLETED),
    ).toBe(false);
    expect(
      canTransitionAgendaStatus(AppointmentStatus.CANCELLED, AppointmentStatus.SCHEDULED),
    ).toBe(false);
    expect(
      canTransitionAgendaStatus(AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED),
    ).toBe(false);
  });

  it('computes America/Lima date parts and ISO week bounds accurately', () => {
    const dt = new Date('2026-12-21T09:30:00-05:00');
    const parts = toLimaParts(dt);
    expect(parts.dateStr).toBe('2026-12-21');
    expect(parts.timeStr).toBe('09:30');
    expect(parts.minutesOfDay).toBe(570);
    expect(parts.dayOfWeek).toBe(1); // Monday

    expect(getMondayOfIsoWeek('2026-12-23')).toBe('2026-12-21');
    expect(getMondayOfIsoWeek('2026-12-27')).toBe('2026-12-21');
    expect(addDaysToIsoDate('2026-12-21', 6)).toBe('2026-12-27');
  });

  it('builds honest manual wa.me reminder links only when eligible', () => {
    expect(normalizePeruWhatsappPhone('987-654-321')).toBe('51987654321');
    expect(normalizePeruWhatsappPhone('+51 987 654 321')).toBe('51987654321');
    expect(normalizePeruWhatsappPhone('123')).toBeNull();

    const eligible = buildWhatsappReminderLink({
      appointmentCode: 'CIT-20261221-0001',
      dbStatus: AppointmentStatus.SCHEDULED,
      startsAt: new Date('2026-12-21T09:00:00-05:00'),
      patientFirstName: 'María',
      patientWhatsappPhone: '987654321',
      patientPhone: null,
      patientWhatsappOptIn: true,
      doctorFullName: 'Carlos Pérez',
      specialtyName: 'Cardiología',
      consultingRoomName: 'Consultorio 101',
    });

    expect(eligible.eligible).toBe(true);
    expect(eligible.deliveryMode).toBe('MANUAL_WA_ME_LINK');
    expect(eligible.waMeUrl).toContain('https://wa.me/51987654321?text=');
    expect(eligible.messagePreview).toContain('21/12/2026');
    expect(eligible.messagePreview).toContain('09:00');

    const optedOut = buildWhatsappReminderLink({
      appointmentCode: 'CIT-20261221-0001',
      dbStatus: AppointmentStatus.SCHEDULED,
      startsAt: new Date('2026-12-21T09:00:00-05:00'),
      patientFirstName: 'María',
      patientWhatsappPhone: '987654321',
      patientPhone: null,
      patientWhatsappOptIn: false,
      doctorFullName: 'Carlos Pérez',
      specialtyName: 'Cardiología',
      consultingRoomName: null,
    });
    expect(optedOut.eligible).toBe(false);
    expect(optedOut.waMeUrl).toBeNull();
  });
});
