import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AllergySeverity,
  AppointmentStatus,
  AuditOutcome,
  ClinicalNoteType,
  ClinicalRecordStatus,
  ConsultationStatus,
  MedicalHistoryCategory,
  Prisma,
  QueuePriority,
  WaitingQueueStatus,
} from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AncillaryService } from '../ancillary/ancillary.service';
import { ancillaryTypeToLabel, toTrayStatus } from '../ancillary/ancillary-type.util';
import { toAgendaStatus } from '../appointments/appointment-status.util';
import { getLimaDayBounds, getTodayLimaDateStr, toLimaParts } from '../appointments/lima-date.util';
import { AuditService } from '../audit/audit.service';
import { calculateAgeInLima, parseIsoCalendarDate } from '../patients/age.util';
import {
  calculateBmi,
  parseDiagnosisTypeInput,
  type RectifiableConsultationSection,
  toDiagnosisTypeLabel,
} from './clinical-calculations.util';
import type {
  CreateAddendumDto,
  CreateEvolutionNoteDto,
  CreateRectificationDto,
  FinalizeConsultationDto,
  QueryWorkbenchDto,
  SaveConsultationDraftDto,
  StartConsultationDto,
} from './dto/consultations.dto';

const ALLERGY_SEVERITY_RANK: Record<AllergySeverity, number> = {
  [AllergySeverity.LIFE_THREATENING]: 0,
  [AllergySeverity.SEVERE]: 1,
  [AllergySeverity.MODERATE]: 2,
  [AllergySeverity.MILD]: 3,
};

const PRIORITY_RANK: Record<QueuePriority, number> = {
  [QueuePriority.URGENT]: 0,
  [QueuePriority.PREFERENTIAL]: 1,
  [QueuePriority.NORMAL]: 2,
};

const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  secondLastName: true,
} satisfies Prisma.UserSelect;

const CONSULTATION_DETAIL_INCLUDE = {
  appointment: {
    select: {
      id: true,
      appointmentCode: true,
      startsAt: true,
      endsAt: true,
      status: true,
      appointmentType: true,
      reason: true,
      waitingQueueEntry: {
        select: { id: true, ticketNumber: true, priority: true, status: true, checkedInAt: true },
      },
    },
  },
  patient: {
    include: {
      identifiers: {
        where: { deletedAt: null },
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
      },
      allergies: {
        where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
        orderBy: { createdAt: 'desc' as const },
      },
      medicalHistories: {
        where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
        orderBy: { createdAt: 'desc' as const },
      },
    },
  },
  doctor: {
    include: {
      user: { select: USER_SUMMARY_SELECT },
      doctorSpecialties: {
        where: { isActive: true },
        select: { specialtyId: true, specialtyRegistryCode: true },
      },
    },
  },
  signedByDoctor: {
    include: {
      user: { select: USER_SUMMARY_SELECT },
    },
  },
  specialty: { select: { id: true, code: true, name: true } },
  consultingRoom: { select: { id: true, code: true, name: true, floor: true } },
  vitalSigns: {
    orderBy: { recordedAt: 'desc' as const },
    include: { recordedByUser: { select: USER_SUMMARY_SELECT } },
  },
  diagnoses: {
    orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
    include: {
      cie10: { select: { id: true, code: true, description: true, chapter: true } },
      recordedByUser: { select: USER_SUMMARY_SELECT },
    },
  },
  notes: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' as const },
    include: { authorUser: { select: USER_SUMMARY_SELECT } },
  },
  prescriptions: {
    where: { deletedAt: null },
    orderBy: { issuedAt: 'desc' as const },
    include: {
      items: { orderBy: { sortOrder: 'asc' as const } },
      documents: {
        include: {
          document: { select: { id: true, documentCode: true, title: true, issuedAt: true } },
        },
      },
    },
  },
  ancillaryOrders: {
    where: { deletedAt: null },
    orderBy: { orderedAt: 'desc' as const },
    select: {
      id: true,
      orderNumber: true,
      ancillaryType: true,
      requestedStudyName: true,
      priority: true,
      status: true,
      clinicalIndication: true,
      observations: true,
      orderedAt: true,
      studyLines: {
        orderBy: { sortOrder: 'asc' as const },
        select: {
          id: true,
          codeSnapshot: true,
          nameSnapshot: true,
          sectionSnapshot: true,
          specimenSnapshot: true,
        },
      },
      documentRelations: {
        where: {
          document: { deletedAt: null, status: { not: 'REVOKED' as const } },
        },
        orderBy: { createdAt: 'asc' as const },
        select: {
          id: true,
          relationRole: true,
          document: {
            select: {
              id: true,
              documentCode: true,
              title: true,
              issuedAt: true,
              file: {
                select: {
                  originalFilename: true,
                  mimeType: true,
                  sizeBytes: true,
                },
              },
            },
          },
        },
      },
      results: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' as const },
        select: {
          id: true,
          resultCode: true,
          status: true,
          reportTitle: true,
          reportContent: true,
          summaryText: true,
          observations: true,
          structuredValues: true,
          isCriticalAbnormal: true,
          performedAt: true,
          authorizedAt: true,
          validatedAt: true,
          documentRelations: {
            where: {
              document: { deletedAt: null, status: { not: 'REVOKED' as const } },
            },
            orderBy: { createdAt: 'asc' as const },
            select: {
              id: true,
              relationRole: true,
              document: {
                select: {
                  id: true,
                  documentCode: true,
                  title: true,
                  issuedAt: true,
                  file: {
                    select: {
                      originalFilename: true,
                      mimeType: true,
                      sizeBytes: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  createdByUser: { select: USER_SUMMARY_SELECT },
  updatedByUser: { select: USER_SUMMARY_SELECT },
} satisfies Prisma.ConsultationInclude;

type ConsultationDetailRow = Prisma.ConsultationGetPayload<{
  include: typeof CONSULTATION_DETAIL_INCLUDE;
}>;

function formatFullName(person: {
  firstName: string;
  lastName: string;
  secondLastName?: string | null;
}): string {
  return [person.firstName, person.lastName, person.secondLastName].filter(Boolean).join(' ');
}

function serializeUser(
  user: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
  } | null,
) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    fullName: formatFullName(user),
  };
}

function decimalToNumber(val: Prisma.Decimal | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  return Number(val);
}

function generateConsultationCode(limaDateStr: string): string {
  const compact = limaDateStr.replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `CON-${compact}-${suffix}`;
}

@Injectable()
export class ConsultationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ancillaryService: AncillaryService,
    private readonly auditService: AuditService,
  ) {}

  private serializeVitalSign(v: ConsultationDetailRow['vitalSigns'][number]) {
    return {
      id: v.id,
      recordedAt: v.recordedAt.toISOString(),
      systolicBpMmhg: v.systolicBpMmhg,
      diastolicBpMmhg: v.diastolicBpMmhg,
      heartRateBpm: v.heartRateBpm,
      respiratoryRateRpm: v.respiratoryRateRpm,
      temperatureCelsius: decimalToNumber(v.temperatureCelsius),
      oxygenSaturationPct: decimalToNumber(v.oxygenSaturationPct),
      weightKg: decimalToNumber(v.weightKg),
      heightCm: decimalToNumber(v.heightCm),
      bmi: decimalToNumber(v.bmi),
      capillaryGlucoseMgDl: decimalToNumber(v.capillaryGlucoseMgDl),
      painScaleScore: v.painScaleScore,
      notes: v.notes,
      recordedBy: serializeUser(v.recordedByUser),
    };
  }

  private serializeConsultation(row: ConsultationDetailRow) {
    const startLima = toLimaParts(row.appointment.startsAt);
    const primaryId =
      row.patient.identifiers.find((id) => id.isPrimary) ?? row.patient.identifiers[0] ?? null;
    const sortedAllergies = [...row.patient.allergies].sort(
      (a, b) => ALLERGY_SEVERITY_RANK[a.severity] - ALLERGY_SEVERITY_RANK[b.severity],
    );
    const personalHistories = row.patient.medicalHistories.filter(
      (h) => h.category !== MedicalHistoryCategory.FAMILY,
    );
    const familyHistories = row.patient.medicalHistories.filter(
      (h) => h.category === MedicalHistoryCategory.FAMILY,
    );
    const matchingSpec = row.doctor.doctorSpecialties.find(
      (ds) => ds.specialtyId === row.specialtyId,
    );
    const effectiveRne = row.doctor.rneNumber ?? matchingSpec?.specialtyRegistryCode ?? null;

    const evolutionNotes = row.notes
      .filter((n) => !n.isAddendum)
      .map((n) => ({
        id: n.id,
        noteType: n.noteType,
        content: n.content,
        author: serializeUser(n.authorUser),
        createdAt: n.createdAt.toISOString(),
      }));

    const amendments = row.notes
      .filter((n) => n.isAddendum)
      .map((n) => ({
        id: n.id,
        amendmentKind: n.amendmentKind ?? 'ADDENDUM',
        targetSection: n.targetSection,
        reason: n.reason,
        content: n.content,
        previousSnapshot: n.previousSnapshot,
        author: serializeUser(n.authorUser),
        signedAt: (n.signedAt ?? n.createdAt).toISOString(),
        createdAt: n.createdAt.toISOString(),
      }));

    return {
      id: row.id,
      consultationCode: row.consultationCode,
      status: row.status,
      isFinalized:
        row.status === ConsultationStatus.SIGNED_CLOSED ||
        row.status === ConsultationStatus.AMENDED,
      version: row.version,
      startedAt: row.startedAt.toISOString(),
      draftSavedAt: row.draftSavedAt?.toISOString() ?? null,
      closedAt: row.closedAt?.toISOString() ?? null,
      signedAt: row.signedAt?.toISOString() ?? null,
      appointment: {
        id: row.appointment.id,
        appointmentCode: row.appointment.appointmentCode,
        date: startLima.dateStr,
        startTime: startLima.timeStr,
        status: toAgendaStatus(row.appointment.status),
        appointmentType: row.appointment.appointmentType,
        reason: row.appointment.reason,
        waitingQueue: row.appointment.waitingQueueEntry
          ? {
              id: row.appointment.waitingQueueEntry.id,
              ticketNumber: row.appointment.waitingQueueEntry.ticketNumber,
              priority: row.appointment.waitingQueueEntry.priority,
              status: row.appointment.waitingQueueEntry.status,
            }
          : null,
      },
      patient: {
        id: row.patient.id,
        medicalRecordNumber: row.patient.medicalRecordNumber,
        fullName: formatFullName(row.patient),
        birthDate: row.patient.birthDate.toISOString().slice(0, 10),
        calculatedAge: calculateAgeInLima(row.patient.birthDate),
        biologicalSex: row.patient.biologicalSex,
        bloodType: row.patient.bloodType,
        phone: row.patient.phone,
        primaryIdentifier: primaryId
          ? {
              identifierType: primaryId.identifierType,
              identifierNumber: primaryId.identifierNumber,
            }
          : null,
        highlightedAllergies: sortedAllergies.map((a) => ({
          id: a.id,
          allergenType: a.allergenType,
          allergenName: a.allergenName,
          reactionDescription: a.reactionDescription,
          severity: a.severity,
        })),
        antecedents: {
          personal: personalHistories.map((h) => ({
            id: h.id,
            category: h.category,
            conditionName: h.conditionName,
            diagnosedYear: h.diagnosedYear,
            notes: h.notes,
          })),
          family: familyHistories.map((h) => ({
            id: h.id,
            conditionName: h.conditionName,
            familyRelationship: h.familyRelationship,
            notes: h.notes,
          })),
        },
      },
      doctor: {
        id: row.doctor.id,
        shortCode: row.doctor.shortCode,
        fullName: formatFullName(row.doctor.user),
        professionalLicenseType: row.doctor.professionalLicenseType,
        cmpNumber: row.doctor.cmpNumber,
        rneNumber: effectiveRne,
        signatureText: row.doctor.signatureText,
      },
      signedByDoctor: row.signedByDoctor
        ? {
            id: row.signedByDoctor.id,
            fullName: formatFullName(row.signedByDoctor.user),
            cmpNumber: row.signedByDoctor.cmpNumber,
            rneNumber: row.signedByDoctor.rneNumber,
          }
        : null,
      specialty: row.specialty,
      consultingRoom: row.consultingRoom,
      chiefComplaint: row.chiefComplaint,
      illnessDuration: row.illnessDuration,
      anamnesis: row.anamnesis,
      physicalExam: row.physicalExam,
      assessment: row.assessment,
      clinicalPlan: row.clinicalPlan,
      evolution: row.evolution,
      recommendations: row.recommendations,
      nextControlDate: row.nextControlDate ? row.nextControlDate.toISOString().slice(0, 10) : null,
      soap: {
        subjective: row.soapSubjective,
        objective: row.soapObjective,
        assessment: row.soapAssessment,
        plan: row.soapPlan,
      },
      vitalSigns: row.vitalSigns.map((v) => this.serializeVitalSign(v)),
      latestVitalSign: row.vitalSigns[0] ? this.serializeVitalSign(row.vitalSigns[0]) : null,
      diagnoses: row.diagnoses.map((d) => ({
        id: d.id,
        cie10Id: d.cie10Id,
        code: d.cie10.code,
        description: d.cie10.description,
        chapter: d.cie10.chapter,
        diagnosisType: d.diagnosisType,
        diagnosisTypeLabel: toDiagnosisTypeLabel(d.diagnosisType),
        isPrimary: d.isPrimary,
        clinicalNotes: d.clinicalNotes,
        recordedBy: serializeUser(d.recordedByUser),
        createdAt: d.createdAt.toISOString(),
      })),
      evolutionNotes,
      amendments,
      prescriptions: row.prescriptions.map((p) => ({
        id: p.id,
        prescriptionNumber: p.prescriptionNumber,
        status: p.status,
        issuedAt: p.issuedAt.toISOString(),
        validUntil: p.validUntil ? p.validUntil.toISOString().slice(0, 10) : null,
        generalIndications: p.generalIndications,
        itemsCount: p.items.length,
        hasArchivedPdf: p.documents.length > 0,
        items: p.items.map((item) => ({
          id: item.id,
          medicationId: item.medicationId,
          medicationCodeSnapshot: item.medicationCodeSnapshot,
          medicationNameSnapshot: item.medicationNameSnapshot ?? item.dciDescription,
          commercialNameSnapshot: item.commercialNameSnapshot,
          presentationSnapshot: item.presentationSnapshot,
          concentrationSnapshot: item.concentrationSnapshot,
          pharmaceuticalFormSnapshot: item.pharmaceuticalFormSnapshot,
          dciDescription: item.dciDescription,
          dose: item.dose,
          frequency: item.frequency,
          administrationRoute: item.administrationRoute,
          duration: item.duration,
          totalQuantity: Number(item.totalQuantity),
          quantityUnit: item.quantityUnit,
          instructions: item.instructions,
          sortOrder: item.sortOrder,
        })),
      })),
      ancillaryOrders: row.ancillaryOrders.map((ord) => ({
        id: ord.id,
        orderNumber: ord.orderNumber,
        ancillaryType: ord.ancillaryType,
        ancillaryTypeLabel: ancillaryTypeToLabel(ord.ancillaryType),
        requestedStudyName: ord.requestedStudyName ?? ancillaryTypeToLabel(ord.ancillaryType),
        priority: ord.priority,
        status: ord.status,
        trayStatus: toTrayStatus(ord.status),
        clinicalIndication: ord.clinicalIndication,
        observations: ord.observations,
        orderedAt: ord.orderedAt.toISOString(),
        studyLines: ord.studyLines.map((ln) => ({
          id: ln.id,
          code: ln.codeSnapshot,
          name: ln.nameSnapshot,
          section: ln.sectionSnapshot,
          specimen: ln.specimenSnapshot,
        })),
        attachments: ord.documentRelations.map((rel) => ({
          id: rel.document.id,
          documentCode: rel.document.documentCode,
          title: rel.document.title,
          originalFilename: rel.document.file?.originalFilename ?? rel.document.title,
          mimeType: rel.document.file?.mimeType ?? 'application/octet-stream',
          sizeBytes: Number(rel.document.file?.sizeBytes ?? 0),
          downloadPath: `/api/v1/documents/${rel.document.id}/download`,
        })),
        results: ord.results.map((res) => ({
          id: res.id,
          resultCode: res.resultCode,
          status: res.status,
          reportTitle: res.reportTitle,
          reportContent: res.reportContent,
          summaryText: res.summaryText,
          observations: res.observations,
          structuredValues: res.structuredValues,
          isCriticalAbnormal: res.isCriticalAbnormal,
          performedAt: res.performedAt?.toISOString() ?? null,
          authorizedAt: (res.authorizedAt ?? res.validatedAt)?.toISOString() ?? null,
          attachments: res.documentRelations.map((rel) => ({
            id: rel.document.id,
            documentCode: rel.document.documentCode,
            title: rel.document.title,
            originalFilename: rel.document.file?.originalFilename ?? rel.document.title,
            mimeType: rel.document.file?.mimeType ?? 'application/octet-stream',
            sizeBytes: Number(rel.document.file?.sizeBytes ?? 0),
            downloadPath: `/api/v1/documents/${rel.document.id}/download`,
          })),
        })),
      })),
      createdBy: serializeUser(row.createdByUser),
      updatedBy: serializeUser(row.updatedByUser),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // ==================== DOCTOR WORKBENCH (PANTALLA DEL MÉDICO) ====================

  async getDoctorWorkbench(query: QueryWorkbenchDto, actor: AuthenticatedPrincipal) {
    const date = query.date ?? getTodayLimaDateStr();
    const { start, end } = getLimaDayBounds(date);
    const isAdmin = actor.roles.includes('ADMIN');

    const effectiveDoctorId = isAdmin
      ? (query.doctorId ?? undefined)
      : (actor.doctorId ?? undefined);

    if (!isAdmin && !effectiveDoctorId) {
      throw new ForbiddenException({
        error: 'DOCTOR_PROFILE_REQUIRED',
        message: 'La cuenta no tiene un perfil médico vinculado para acceder a la bandeja médica',
      });
    }

    const appointments = await this.prisma.appointment.findMany({
      where: {
        deletedAt: null,
        startsAt: { gte: start, lte: end },
        // El médico solo ve pacientes que ya pasaron Triaje (IN_TRIAGE, IN_CONSULTATION, COMPLETED).
        // Citas recién agendadas (SCHEDULED) o recién ingresadas sin triaje (CHECKED_IN) permanecen en Recepción/Triaje.
        status: isAdmin
          ? {
              notIn: [
                AppointmentStatus.CANCELLED,
                AppointmentStatus.NO_SHOW,
                AppointmentStatus.RESCHEDULED,
              ],
            }
          : {
              in: [
                AppointmentStatus.IN_TRIAGE,
                AppointmentStatus.IN_CONSULTATION,
                AppointmentStatus.COMPLETED,
              ],
            },
        ...(effectiveDoctorId ? { doctorId: effectiveDoctorId } : {}),
      },
      include: {
        patient: {
          include: {
            identifiers: {
              where: { deletedAt: null, isPrimary: true },
              take: 1,
            },
            allergies: {
              where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
              select: { id: true, allergenName: true, severity: true },
            },
          },
        },
        doctor: {
          include: { user: { select: USER_SUMMARY_SELECT } },
        },
        specialty: { select: { id: true, code: true, name: true } },
        consultingRoom: { select: { id: true, code: true, name: true } },
        waitingQueueEntry: true,
        consultation: {
          select: {
            id: true,
            consultationCode: true,
            status: true,
            signedAt: true,
            ancillaryOrders: {
              where: { deletedAt: null },
              select: { id: true, status: true },
            },
          },
        },
      },
      orderBy: { startsAt: 'asc' },
    });

    const mapped = appointments.map((appt) => {
      const startLima = toLimaParts(appt.startsAt);
      const endLima = toLimaParts(appt.endsAt);
      const agendaStatus = toAgendaStatus(appt.status);
      const severeAllergies = appt.patient.allergies.filter(
        (a) =>
          a.severity === AllergySeverity.SEVERE || a.severity === AllergySeverity.LIFE_THREATENING,
      );
      const primaryId = appt.patient.identifiers[0] ?? null;

      return {
        appointmentId: appt.id,
        appointmentCode: appt.appointmentCode,
        date: startLima.dateStr,
        startTime: startLima.timeStr,
        endTime: endLima.timeStr,
        status: agendaStatus,
        reason: appt.reason,
        specialty: appt.specialty,
        consultingRoom: appt.consultingRoom,
        doctor: {
          id: appt.doctor.id,
          shortCode: appt.doctor.shortCode,
          cmpNumber: appt.doctor.cmpNumber,
          fullName: formatFullName(appt.doctor.user),
        },
        patient: {
          id: appt.patient.id,
          medicalRecordNumber: appt.patient.medicalRecordNumber,
          fullName: formatFullName(appt.patient),
          calculatedAge: calculateAgeInLima(appt.patient.birthDate),
          biologicalSex: appt.patient.biologicalSex,
          primaryIdentifier: primaryId
            ? {
                identifierType: primaryId.identifierType,
                identifierNumber: primaryId.identifierNumber,
              }
            : null,
          activeAllergiesCount: appt.patient.allergies.length,
          hasSevereAllergy: severeAllergies.length > 0,
          allergyNames: appt.patient.allergies.map((a) => a.allergenName),
        },
        waitingQueue: appt.waitingQueueEntry
          ? {
              id: appt.waitingQueueEntry.id,
              ticketNumber: appt.waitingQueueEntry.ticketNumber,
              priority: appt.waitingQueueEntry.priority,
              queueStatus: appt.waitingQueueEntry.status,
              checkedInAt: appt.waitingQueueEntry.checkedInAt.toISOString(),
              waitMinutes: Math.max(
                0,
                Math.round((Date.now() - appt.waitingQueueEntry.checkedInAt.getTime()) / 60_000),
              ),
            }
          : null,
        consultation: appt.consultation
          ? {
              id: appt.consultation.id,
              consultationCode: appt.consultation.consultationCode,
              status: appt.consultation.status,
              signedAt: appt.consultation.signedAt?.toISOString() ?? null,
            }
          : null,
        labSummary: (() => {
          const orders = appt.consultation?.ancillaryOrders ?? [];
          const active = orders.filter((o) => o.status !== 'CANCELLED');
          const completedLabCount = active.filter(
            (o) => o.status === 'REPORTED' || o.status === 'PARTIALLY_REPORTED',
          ).length;
          const pendingLabCount = active.length - completedLabCount;
          return {
            totalLabCount: active.length,
            pendingLabCount,
            completedLabCount,
          };
        })(),
      };
    });

    const waitingAppointments = mapped
      .filter((a) => a.status === 'EN_ESPERA')
      .sort((a, b) => {
        const pA = a.waitingQueue ? PRIORITY_RANK[a.waitingQueue.priority] : 9;
        const pB = b.waitingQueue ? PRIORITY_RANK[b.waitingQueue.priority] : 9;
        if (pA !== pB) return pA - pB;
        return (a.waitingQueue?.checkedInAt ?? a.startTime).localeCompare(
          b.waitingQueue?.checkedInAt ?? b.startTime,
        );
      });
    const inConsultationAppointments = mapped.filter((a) => a.status === 'EN_CONSULTA');
    const pendingAppointments = mapped.filter((a) => a.status === 'PROGRAMADA');
    const completedAppointments = mapped.filter((a) => a.status === 'ATENDIDA');

    return {
      date,
      doctorId: effectiveDoctorId ?? null,
      summary: {
        totalToday: mapped.length,
        waitingCount: waitingAppointments.length,
        inConsultationCount: inConsultationAppointments.length,
        pendingCount: pendingAppointments.length,
        completedCount: completedAppointments.length,
      },
      waitingAppointments,
      inConsultationAppointments,
      pendingAppointments,
      completedAppointments,
      patientsOfDay: mapped,
    };
  }

  // ==================== PATIENT CLINICAL HISTORY ====================

  private isDoctorScoped(actor?: AuthenticatedPrincipal): boolean {
    if (!actor) return false;
    return !actor.roles.includes('ADMIN') && actor.roles.includes('MEDICO');
  }

  async getPatientClinicalHistory(patientId: string, actor?: AuthenticatedPrincipal) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, deletedAt: null },
      include: {
        identifiers: {
          where: { deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
        allergies: {
          where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
          orderBy: { createdAt: 'desc' },
        },
        medicalHistories: {
          where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    if (this.isDoctorScoped(actor)) {
      if (!actor?.doctorId) {
        throw new ForbiddenException('Perfil médico no vinculado para consultar historias clínicas');
      }
      const linked = await this.prisma.patient.count({
        where: {
          id: patientId,
          deletedAt: null,
          OR: [
            { appointments: { some: { doctorId: actor.doctorId, deletedAt: null } } },
            { consultations: { some: { doctorId: actor.doctorId, deletedAt: null } } },
            { prescriptions: { some: { doctorId: actor.doctorId, deletedAt: null } } },
            { ancillaryOrders: { some: { orderedByDoctorId: actor.doctorId, deletedAt: null } } },
          ],
        },
      });
      if (linked === 0) {
        throw new ForbiddenException(
          'Solo puede consultar la historia clínica de pacientes vinculados a su atención',
        );
      }
    }

    const [consultations, latestVital, authorizedAncillaryResults] = await Promise.all([
      this.prisma.consultation.findMany({
        where: { patientId, deletedAt: null },
        include: CONSULTATION_DETAIL_INCLUDE,
        orderBy: { startedAt: 'desc' },
      }),
      this.prisma.vitalSign.findFirst({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        include: { recordedByUser: { select: USER_SUMMARY_SELECT } },
      }),
      this.ancillaryService.getPatientAuthorizedResults(patientId),
    ]);

    const sortedAllergies = [...patient.allergies].sort(
      (a, b) => ALLERGY_SEVERITY_RANK[a.severity] - ALLERGY_SEVERITY_RANK[b.severity],
    );
    const primaryId =
      patient.identifiers.find((id) => id.isPrimary) ?? patient.identifiers[0] ?? null;

    return {
      patient: {
        id: patient.id,
        medicalRecordNumber: patient.medicalRecordNumber,
        fullName: formatFullName(patient),
        birthDate: patient.birthDate.toISOString().slice(0, 10),
        calculatedAge: calculateAgeInLima(patient.birthDate),
        biologicalSex: patient.biologicalSex,
        bloodType: patient.bloodType,
        phone: patient.phone,
        primaryIdentifier: primaryId
          ? {
              identifierType: primaryId.identifierType,
              identifierNumber: primaryId.identifierNumber,
            }
          : null,
      },
      highlightedAllergies: sortedAllergies.map((a) => ({
        id: a.id,
        allergenType: a.allergenType,
        allergenName: a.allergenName,
        reactionDescription: a.reactionDescription,
        severity: a.severity,
      })),
      antecedents: {
        personal: patient.medicalHistories
          .filter((h) => h.category !== MedicalHistoryCategory.FAMILY)
          .map((h) => ({
            id: h.id,
            category: h.category,
            conditionName: h.conditionName,
            diagnosedYear: h.diagnosedYear,
            notes: h.notes,
          })),
        family: patient.medicalHistories
          .filter((h) => h.category === MedicalHistoryCategory.FAMILY)
          .map((h) => ({
            id: h.id,
            conditionName: h.conditionName,
            familyRelationship: h.familyRelationship,
            notes: h.notes,
          })),
      },
      latestVitalSigns: latestVital ? this.serializeVitalSign(latestVital) : null,
      authorizedAncillaryResults,
      previousConsultations: consultations.map((c) => this.serializeConsultation(c)),
    };
  }

  // ==================== START / OPEN CONSULTATION ====================

  async startConsultation(
    dto: StartConsultationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: dto.appointmentId, deletedAt: null },
      include: {
        consultation: { select: { id: true } },
        waitingQueueEntry: true,
      },
    });

    if (!appointment) {
      throw new NotFoundException('Cita médica no encontrada');
    }

    const isAdmin = actor.roles.includes('ADMIN');
    if (!isAdmin && actor.doctorId !== appointment.doctorId) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'CONSULTATION_START_DENIED',
        entityName: 'appointments',
        entityId: appointment.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { assignedDoctorId: appointment.doctorId, actorDoctorId: actor.doctorId },
      });
      throw new ForbiddenException({
        error: 'CONSULTATION_ACCESS_DENIED',
        message: 'Solo el médico asignado a esta cita puede iniciar o atender la consulta',
      });
    }

    if (
      appointment.status === AppointmentStatus.CANCELLED ||
      appointment.status === AppointmentStatus.NO_SHOW ||
      appointment.status === AppointmentStatus.RESCHEDULED
    ) {
      throw new ConflictException({
        error: 'APPOINTMENT_NOT_ATTENDABLE',
        message: `No se puede iniciar una consulta para una cita en estado ${toAgendaStatus(appointment.status)}`,
      });
    }

    if (appointment.consultation) {
      return this.getConsultationById(appointment.consultation.id);
    }

    const dateStr = toLimaParts(appointment.startsAt).dateStr;
    const now = new Date();

    const created = await this.prisma.$transaction(async (tx) => {
          const cleanAppointmentReason =
            appointment.reason?.trim() === 'Atención rápida en recepción (sin reserva previa)'
              ? ''
              : (appointment.reason?.trim() ?? '');
          const consultation = await tx.consultation.create({
            data: {
              consultationCode: generateConsultationCode(dateStr),
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              specialtyId: appointment.specialtyId,
              consultingRoomId: appointment.consultingRoomId,
              status: ConsultationStatus.IN_PROGRESS,
              chiefComplaint: dto.chiefComplaint?.trim() || cleanAppointmentReason,
          illnessDuration: dto.illnessDuration?.trim() || null,
          draftSavedAt: now,
          createdByUserId: actor.userId,
        },
      });

      // Vincular signos vitales de triaje previos tomados para esta cita
      await tx.vitalSign.updateMany({
        where: { appointmentId: appointment.id, consultationId: null },
        data: { consultationId: consultation.id },
      });

      // Pasar cita a EN_CONSULTA si estaba PROGRAMADA o EN_ESPERA
      if (
        appointment.status === AppointmentStatus.SCHEDULED ||
        appointment.status === AppointmentStatus.CONFIRMED ||
        appointment.status === AppointmentStatus.CHECKED_IN ||
        appointment.status === AppointmentStatus.IN_TRIAGE
      ) {
        await tx.appointment.update({
          where: { id: appointment.id },
          data: {
            status: AppointmentStatus.IN_CONSULTATION,
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });

        await tx.appointmentStatusHistory.create({
          data: {
            appointmentId: appointment.id,
            previousStatus: appointment.status,
            newStatus: AppointmentStatus.IN_CONSULTATION,
            reason: `Atención médica iniciada (${consultation.consultationCode})`,
            changedByUserId: actor.userId,
          },
        });

        if (appointment.waitingQueueEntry) {
          await tx.waitingQueueEntry.update({
            where: { id: appointment.waitingQueueEntry.id },
            data: {
              status: WaitingQueueStatus.IN_ATTENTION,
              calledAt: appointment.waitingQueueEntry.calledAt ?? now,
              attendedAt: now,
              updatedByUserId: actor.userId,
            },
          });
        }
      }

      return tx.consultation.findUniqueOrThrow({
        where: { id: consultation.id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_STARTED',
      entityName: 'consultations',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        consultationCode: created.consultationCode,
        appointmentId: created.appointmentId,
        patientId: created.patientId,
      },
    });

    return this.serializeConsultation(created);
  }

  async getConsultationById(id: string, actor?: AuthenticatedPrincipal) {
    const row = await this.prisma.consultation.findFirst({
      where: { id, deletedAt: null },
      include: CONSULTATION_DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Consulta médica no encontrada');
    }
    if (this.isDoctorScoped(actor) && row.doctorId !== actor?.doctorId) {
      throw new ForbiddenException(
        'Solo el médico tratante o un administrador puede consultar esta atención clínica',
      );
    }
    return this.serializeConsultation(row);
  }

  // ==================== SAVE DRAFT (IN_PROGRESS ONLY) ====================

  private async applyDraftInsideTx(
    tx: Prisma.TransactionClient,
    consultationId: string,
    dto: SaveConsultationDraftDto,
    actor: AuthenticatedPrincipal,
  ) {
    const existing = await tx.consultation.findFirst({
      where: { id: consultationId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Consulta médica no encontrada');
    }

    if (existing.status !== ConsultationStatus.IN_PROGRESS) {
      throw new ConflictException({
        error: 'CONSULTATION_FINALIZED_IMMUTABLE',
        message:
          'Una consulta finalizada no puede modificarse directamente. Registre una addenda o rectificación formal.',
      });
    }

    if (dto.version !== undefined && dto.version !== existing.version) {
      throw new ConflictException({
        error: 'CONSULTATION_VERSION_CONFLICT',
        message:
          'El borrador de la consulta fue actualizado en otra sesión o pestaña. Recargue antes de guardar.',
      });
    }

    const nextControlDate =
      dto.nextControlDate === undefined
        ? undefined
        : dto.nextControlDate === null || dto.nextControlDate === ''
          ? null
          : parseIsoCalendarDate(dto.nextControlDate);

    await tx.consultation.update({
      where: { id: consultationId },
      data: {
        ...(dto.chiefComplaint !== undefined ? { chiefComplaint: dto.chiefComplaint.trim() } : {}),
        ...(dto.illnessDuration !== undefined
          ? { illnessDuration: dto.illnessDuration?.trim() || null }
          : {}),
        ...(dto.anamnesis !== undefined ? { anamnesis: dto.anamnesis?.trim() || null } : {}),
        ...(dto.physicalExam !== undefined
          ? { physicalExam: dto.physicalExam?.trim() || null }
          : {}),
        ...(dto.assessment !== undefined ? { assessment: dto.assessment?.trim() || null } : {}),
        ...(dto.clinicalPlan !== undefined
          ? { clinicalPlan: dto.clinicalPlan?.trim() || null }
          : {}),
        ...(dto.evolution !== undefined ? { evolution: dto.evolution?.trim() || null } : {}),
        ...(dto.recommendations !== undefined
          ? { recommendations: dto.recommendations?.trim() || null }
          : {}),
        ...(nextControlDate !== undefined ? { nextControlDate } : {}),
        ...(dto.soapSubjective !== undefined
          ? { soapSubjective: dto.soapSubjective?.trim() || null }
          : {}),
        ...(dto.soapObjective !== undefined
          ? { soapObjective: dto.soapObjective?.trim() || null }
          : {}),
        ...(dto.soapAssessment !== undefined
          ? { soapAssessment: dto.soapAssessment?.trim() || null }
          : {}),
        ...(dto.soapPlan !== undefined ? { soapPlan: dto.soapPlan?.trim() || null } : {}),
        draftSavedAt: new Date(),
        version: { increment: 1 },
        updatedByUserId: actor.userId,
      },
    });

    if (dto.vitalSigns) {
      const vs = dto.vitalSigns;
      if (
        vs.systolicBpMmhg !== undefined &&
        vs.systolicBpMmhg !== null &&
        vs.diastolicBpMmhg !== undefined &&
        vs.diastolicBpMmhg !== null &&
        vs.systolicBpMmhg <= vs.diastolicBpMmhg
      ) {
        throw new BadRequestException(
          'La presión arterial sistólica debe ser mayor que la diastólica',
        );
      }

      const hasAnyVital = Object.values(vs).some(
        (val) => val !== undefined && val !== null && val !== '',
      );
      if (hasAnyVital) {
        const existingVital = await tx.vitalSign.findFirst({
          where: { consultationId },
          orderBy: { recordedAt: 'desc' },
        });

        const nextWeight =
          vs.weightKg !== undefined
            ? vs.weightKg
            : decimalToNumber(existingVital?.weightKg ?? null);
        const nextHeight =
          vs.heightCm !== undefined
            ? vs.heightCm
            : decimalToNumber(existingVital?.heightCm ?? null);
        const computedBmi = calculateBmi(nextWeight, nextHeight);

        const vitalPayload = {
          systolicBpMmhg: vs.systolicBpMmhg ?? null,
          diastolicBpMmhg: vs.diastolicBpMmhg ?? null,
          heartRateBpm: vs.heartRateBpm ?? null,
          respiratoryRateRpm: vs.respiratoryRateRpm ?? null,
          temperatureCelsius: vs.temperatureCelsius ?? null,
          oxygenSaturationPct: vs.oxygenSaturationPct ?? null,
          weightKg: vs.weightKg ?? null,
          heightCm: vs.heightCm ?? null,
          bmi: computedBmi,
          capillaryGlucoseMgDl: vs.capillaryGlucoseMgDl ?? null,
          painScaleScore: vs.painScaleScore ?? null,
          notes: vs.notes?.trim() || null,
          recordedByUserId: actor.userId,
          recordedAt: new Date(),
        };

        if (existingVital) {
          await tx.vitalSign.update({
            where: { id: existingVital.id },
            data: vitalPayload,
          });
        } else {
          await tx.vitalSign.create({
            data: {
              patientId: existing.patientId,
              appointmentId: existing.appointmentId,
              consultationId,
              ...vitalPayload,
            },
          });
        }
      }
    }

    if (dto.diagnoses !== undefined) {
      const seenCie10 = new Set<string>();
      const parsedDiagnoses = dto.diagnoses.map((d) => {
        if (seenCie10.has(d.cie10Id)) {
          throw new BadRequestException(
            'No se puede repetir el mismo código CIE-10 dentro de la misma consulta',
          );
        }
        seenCie10.add(d.cie10Id);
        return {
          cie10Id: d.cie10Id,
          diagnosisType: parseDiagnosisTypeInput(d.diagnosisType),
          isPrimary: Boolean(d.isPrimary),
          clinicalNotes: d.clinicalNotes?.trim() || null,
        };
      });

      if (parsedDiagnoses.length > 0) {
        const foundCodes = await tx.cie10Catalog.findMany({
          where: { id: { in: Array.from(seenCie10) }, isActive: true },
          select: { id: true },
        });
        if (foundCodes.length !== seenCie10.size) {
          throw new BadRequestException(
            'Uno o más códigos CIE-10 seleccionados no existen o están inactivos en el catálogo',
          );
        }

        const primaryCount = parsedDiagnoses.filter((d) => d.isPrimary).length;
        if (primaryCount > 1) {
          throw new BadRequestException('Solo puede marcar un diagnóstico como principal');
        }
        if (primaryCount === 0 && parsedDiagnoses[0]) {
          parsedDiagnoses[0].isPrimary = true;
        }
      }

      await tx.consultationDiagnosis.deleteMany({ where: { consultationId } });
      for (const diag of parsedDiagnoses) {
        await tx.consultationDiagnosis.create({
          data: {
            consultationId,
            cie10Id: diag.cie10Id,
            diagnosisType: diag.diagnosisType,
            isPrimary: diag.isPrimary,
            clinicalNotes: diag.clinicalNotes,
            recordedByUserId: actor.userId,
          },
        });
      }
    }
  }

  async saveDraft(
    id: string,
    dto: SaveConsultationDraftDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.applyDraftInsideTx(tx, id, dto, actor);
      return tx.consultation.findUniqueOrThrow({
        where: { id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_DRAFT_SAVED',
      entityName: 'consultations',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        version: updated.version,
        diagnosesCount: updated.diagnoses.length,
        hasVitalSigns: updated.vitalSigns.length > 0,
      },
    });

    return this.serializeConsultation(updated);
  }

  async addEvolutionNote(
    id: string,
    dto: CreateEvolutionNoteDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.consultation.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, status: true },
      });
      if (!existing) {
        throw new NotFoundException('Consulta médica no encontrada');
      }
      if (existing.status !== ConsultationStatus.IN_PROGRESS) {
        throw new ConflictException({
          error: 'CONSULTATION_FINALIZED_IMMUTABLE',
          message:
            'La consulta ya fue finalizada. Utilice una addenda o rectificación formal para registrar nueva información.',
        });
      }

      await tx.consultationNote.create({
        data: {
          consultationId: id,
          noteType: ClinicalNoteType.EVOLUTION,
          content: dto.content.trim(),
          isAddendum: false,
          authorUserId: actor.userId,
        },
      });

      return tx.consultation.findUniqueOrThrow({
        where: { id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_EVOLUTION_NOTE_ADDED',
      entityName: 'consultation_notes',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
    });

    return this.serializeConsultation(updated);
  }

  // ==================== FINALIZE & SIGN CONSULTATION ====================

  async finalizeConsultation(
    id: string,
    dto: FinalizeConsultationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const now = new Date();

    const finalized = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.consultation.findFirst({
        where: { id, deletedAt: null },
        include: {
          appointment: { include: { waitingQueueEntry: true } },
        },
      });
      if (!existing) {
        throw new NotFoundException('Consulta médica no encontrada');
      }
      if (existing.status !== ConsultationStatus.IN_PROGRESS) {
        throw new ConflictException({
          error: 'CONSULTATION_ALREADY_FINALIZED',
          message: 'La consulta médica ya se encuentra finalizada y firmada',
        });
      }

      // Persiste atómicamente cualquier cambio pendiente del borrador antes de sellar
      if (dto.draft) {
        await this.applyDraftInsideTx(tx, id, dto.draft, actor);
      }

      const current = await tx.consultation.findUniqueOrThrow({
        where: { id },
        include: { diagnoses: { select: { id: true } } },
      });

      const missing: string[] = [];
      if (!current.chiefComplaint || current.chiefComplaint.trim().length < 3) {
        missing.push('Motivo de consulta (mínimo 3 caracteres)');
      }
      if (!current.anamnesis?.trim() && !current.soapSubjective?.trim()) {
        missing.push('Anamnesis o SOAP Subjetivo');
      }
      if (
        !current.assessment?.trim() &&
        !current.soapAssessment?.trim() &&
        !current.clinicalPlan?.trim() &&
        !current.soapPlan?.trim()
      ) {
        missing.push('Evaluación o Plan (o SOAP Evaluación/Plan)');
      }
      if (current.diagnoses.length === 0) {
        missing.push('Al menos un diagnóstico CIE-10');
      }

      if (missing.length > 0) {
        throw new BadRequestException({
          error: 'INCOMPLETE_CONSULTATION_FOR_FINALIZATION',
          message: `Complete los campos mínimos antes de finalizar la atención: ${missing.join('; ')}`,
        });
      }

      await tx.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.SIGNED_CLOSED,
          closedAt: now,
          signedAt: now,
          signedByDoctorId: current.doctorId,
          version: { increment: 1 },
          updatedByUserId: actor.userId,
        },
      });

      if (existing.appointment.status !== AppointmentStatus.COMPLETED) {
        await tx.appointment.update({
          where: { id: existing.appointmentId },
          data: {
            status: AppointmentStatus.COMPLETED,
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });

        await tx.appointmentStatusHistory.create({
          data: {
            appointmentId: existing.appointmentId,
            previousStatus: existing.appointment.status,
            newStatus: AppointmentStatus.COMPLETED,
            reason: `Atención médica finalizada y firmada (${existing.consultationCode})`,
            changedByUserId: actor.userId,
          },
        });

        if (existing.appointment.waitingQueueEntry) {
          await tx.waitingQueueEntry.update({
            where: { id: existing.appointment.waitingQueueEntry.id },
            data: {
              status: WaitingQueueStatus.COMPLETED,
              completedAt: now,
              updatedByUserId: actor.userId,
            },
          });
        }
      }

      return tx.consultation.findUniqueOrThrow({
        where: { id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_FINALIZED',
      entityName: 'consultations',
      entityId: finalized.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        status: finalized.status,
        signedAt: finalized.signedAt?.toISOString(),
        signedByDoctorId: finalized.signedByDoctorId,
      },
    });

    return this.serializeConsultation(finalized);
  }

  // ==================== ADDENDA & RECTIFICATIONS ====================

  async addAddendum(
    id: string,
    dto: CreateAddendumDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.consultation.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, status: true },
      });
      if (!existing) {
        throw new NotFoundException('Consulta médica no encontrada');
      }
      if (
        existing.status !== ConsultationStatus.SIGNED_CLOSED &&
        existing.status !== ConsultationStatus.AMENDED
      ) {
        throw new ConflictException({
          error: 'CONSULTATION_NOT_FINALIZED',
          message:
            'Solo se pueden agregar addendas a consultas finalizadas. Mientras esté en curso edite el borrador.',
        });
      }

      await tx.consultationNote.create({
        data: {
          consultationId: id,
          noteType: ClinicalNoteType.EVOLUTION,
          content: dto.content.trim(),
          isAddendum: true,
          amendmentKind: 'ADDENDUM',
          targetSection: 'GENERAL',
          reason: dto.reason?.trim() || 'Addenda clínica posterior al cierre',
          authorUserId: actor.userId,
          signedAt: now,
        },
      });

      await tx.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.AMENDED,
          updatedByUserId: actor.userId,
        },
      });

      return tx.consultation.findUniqueOrThrow({
        where: { id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_ADDENDUM_ADDED',
      entityName: 'consultations',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { reason: dto.reason?.trim() || null },
    });

    return this.serializeConsultation(updated);
  }

  private extractSectionSnapshot(
    consultation: ConsultationDetailRow,
    section: RectifiableConsultationSection,
  ): Prisma.InputJsonValue {
    switch (section) {
      case 'CHIEF_COMPLAINT':
        return { section, originalValue: consultation.chiefComplaint };
      case 'ANAMNESIS':
        return { section, originalValue: consultation.anamnesis };
      case 'PHYSICAL_EXAM':
        return { section, originalValue: consultation.physicalExam };
      case 'ASSESSMENT':
        return { section, originalValue: consultation.assessment };
      case 'CLINICAL_PLAN':
        return { section, originalValue: consultation.clinicalPlan };
      case 'EVOLUTION':
        return { section, originalValue: consultation.evolution };
      case 'SOAP_SUBJECTIVE':
        return { section, originalValue: consultation.soapSubjective };
      case 'SOAP_OBJECTIVE':
        return { section, originalValue: consultation.soapObjective };
      case 'SOAP_ASSESSMENT':
        return { section, originalValue: consultation.soapAssessment };
      case 'SOAP_PLAN':
        return { section, originalValue: consultation.soapPlan };
      case 'RECOMMENDATIONS':
        return { section, originalValue: consultation.recommendations };
      case 'DIAGNOSES':
        return {
          section,
          originalValue: consultation.diagnoses.map((d) => ({
            code: d.cie10.code,
            description: d.cie10.description,
            type: d.diagnosisType,
            isPrimary: d.isPrimary,
          })),
        };
      case 'VITAL_SIGNS':
        return {
          section,
          originalValue: consultation.vitalSigns[0]
            ? this.serializeVitalSign(consultation.vitalSigns[0])
            : null,
        };
      default:
        return { section, originalValue: null };
    }
  }

  async addRectification(
    id: string,
    dto: CreateRectificationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.consultation.findFirst({
        where: { id, deletedAt: null },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
      if (!existing) {
        throw new NotFoundException('Consulta médica no encontrada');
      }
      if (
        existing.status !== ConsultationStatus.SIGNED_CLOSED &&
        existing.status !== ConsultationStatus.AMENDED
      ) {
        throw new ConflictException({
          error: 'CONSULTATION_NOT_FINALIZED',
          message: 'Solo se pueden registrar rectificaciones formales sobre consultas finalizadas.',
        });
      }

      const previousSnapshot = this.extractSectionSnapshot(existing, dto.targetSection);

      await tx.consultationNote.create({
        data: {
          consultationId: id,
          noteType: ClinicalNoteType.EVOLUTION,
          content: dto.rectifiedContent.trim(),
          isAddendum: true,
          amendmentKind: 'RECTIFICATION',
          targetSection: dto.targetSection,
          reason: dto.reason.trim(),
          previousSnapshot,
          authorUserId: actor.userId,
          signedAt: now,
        },
      });

      // Solo actualiza el estado a AMENDED; los campos originales firmados permanecen inmutables
      await tx.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.AMENDED,
          updatedByUserId: actor.userId,
        },
      });

      return tx.consultation.findUniqueOrThrow({
        where: { id },
        include: CONSULTATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTATION_RECTIFICATION_ADDED',
      entityName: 'consultations',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { targetSection: dto.targetSection, reason: dto.reason.trim() },
    });

    return this.serializeConsultation(updated);
  }
}
