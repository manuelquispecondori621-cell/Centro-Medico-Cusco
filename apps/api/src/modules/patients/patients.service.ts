import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditOutcome, ClinicalRecordStatus, MedicalHistoryCategory, Prisma } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { calculateAgeInLima, parseIsoCalendarDate } from './age.util';
import type {
  CreatePatientAllergyDto,
  CreatePatientContactDto,
  CreatePatientDto,
  CreatePatientMedicalHistoryDto,
  QueryPatientsDto,
  UpdatePatientDto,
  UpdatePatientStatusDto,
} from './dto/patients.dto';
import { normalizeAndValidateIdentifier } from './identifier.util';

const PATIENT_DETAIL_INCLUDE = {
  identifiers: {
    where: { deletedAt: null },
    orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
  },
  contacts: {
    where: { deletedAt: null },
    orderBy: [{ isEmergencyContact: 'desc' as const }, { createdAt: 'asc' as const }],
  },
  allergies: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'desc' as const }],
  },
  medicalHistories: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'desc' as const }],
  },
} satisfies Prisma.PatientInclude;

type PatientWithDetails = Prisma.PatientGetPayload<{ include: typeof PATIENT_DETAIL_INCLUDE }>;

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private serializePatient(patient: PatientWithDetails) {
    const primaryIdentifier =
      patient.identifiers.find((id) => id.isPrimary) ?? patient.identifiers[0] ?? null;
    const fullName = [patient.firstName, patient.lastName, patient.secondLastName]
      .filter(Boolean)
      .join(' ');
    const calculatedAge = calculateAgeInLima(patient.birthDate);

    const personalHistories = patient.medicalHistories.filter(
      (h) => h.category !== MedicalHistoryCategory.FAMILY,
    );
    const familyHistories = patient.medicalHistories.filter(
      (h) => h.category === MedicalHistoryCategory.FAMILY,
    );

    return {
      id: patient.id,
      medicalRecordNumber: patient.medicalRecordNumber,
      firstName: patient.firstName,
      lastName: patient.lastName,
      secondLastName: patient.secondLastName,
      fullName,
      birthDate: patient.birthDate.toISOString().slice(0, 10),
      calculatedAge,
      biologicalSex: patient.biologicalSex,
      bloodType: patient.bloodType,
      maritalStatus: patient.maritalStatus,
      occupation: patient.occupation,
      phone: patient.phone,
      whatsappPhone: patient.whatsappPhone,
      whatsappOptIn: patient.whatsappOptIn,
      email: patient.email,
      ubigeoCode: patient.ubigeoCode,
      addressLine: patient.addressLine,
      isActive: patient.isActive,
      primaryIdentifier,
      identifiers: patient.identifiers,
      contacts: patient.contacts,
      allergies: patient.allergies,
      personalHistories,
      familyHistories,
      createdAt: patient.createdAt,
      updatedAt: patient.updatedAt,
    };
  }

  private generateMedicalRecordNumber(): string {
    const year = new Date().getUTCFullYear();
    const suffix = String(randomInt(100000, 999999));
    return `HC-${year}-${suffix}`;
  }

  private isDoctorOnlyScope(actor?: AuthenticatedPrincipal): boolean {
    if (!actor) return false;
    return (
      !actor.roles.includes('ADMIN') &&
      !actor.roles.includes('RECEPCION') &&
      !actor.roles.includes('AUXILIAR') &&
      actor.roles.includes('MEDICO')
    );
  }

  private buildDoctorPatientFilter(doctorId: string): Prisma.PatientWhereInput {
    return {
      OR: [
        { appointments: { some: { doctorId, deletedAt: null } } },
        { consultations: { some: { doctorId, deletedAt: null } } },
        { prescriptions: { some: { doctorId, deletedAt: null } } },
        { ancillaryOrders: { some: { orderedByDoctorId: doctorId, deletedAt: null } } },
      ],
    };
  }

  async list(query: QueryPatientsDto, actor?: AuthenticatedPrincipal) {
    const doctorOnly = this.isDoctorOnlyScope(actor);
    if (doctorOnly && !actor?.doctorId) {
      return {
        items: [],
        meta: { page: query.page, pageSize: query.pageSize, totalItems: 0, totalPages: 1 },
      };
    }

    const andConditions: Prisma.PatientWhereInput[] = [{ deletedAt: null }];
    if (doctorOnly && actor?.doctorId) {
      andConditions.push(this.buildDoctorPatientFilter(actor.doctorId));
    }

    if (query.isActive !== undefined) {
      andConditions.push({ isActive: query.isActive });
    }

    if (query.identifierType || query.identifierNumber) {
      const normalizedNumber = query.identifierNumber?.trim().toUpperCase();
      andConditions.push({
        identifiers: {
          some: {
            deletedAt: null,
            ...(query.identifierType ? { identifierType: query.identifierType } : {}),
            ...(normalizedNumber
              ? { identifierNumber: { contains: normalizedNumber, mode: 'insensitive' } }
              : {}),
          },
        },
      });
    }

    const search = query.q?.trim();
    if (search) {
      const tokens = search.split(/\s+/).filter((t) => t.length > 0);
      for (const token of tokens) {
        andConditions.push({
          OR: [
            { firstName: { contains: token, mode: 'insensitive' } },
            { lastName: { contains: token, mode: 'insensitive' } },
            { secondLastName: { contains: token, mode: 'insensitive' } },
            { medicalRecordNumber: { contains: token, mode: 'insensitive' } },
            {
              identifiers: {
                some: {
                  deletedAt: null,
                  identifierNumber: { contains: token.toUpperCase(), mode: 'insensitive' },
                },
              },
            },
          ],
        });
      }
    }

    const where: Prisma.PatientWhereInput = { AND: andConditions };

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.patient.findMany({
        where,
        include: PATIENT_DETAIL_INCLUDE,
        orderBy: [{ lastName: 'asc' }, { secondLastName: 'asc' }, { firstName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      items: items.map((p) => this.serializePatient(p)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async getById(id: string, actor?: AuthenticatedPrincipal) {
    const doctorOnly = this.isDoctorOnlyScope(actor);
    const patient = await this.prisma.patient.findFirst({
      where: { id, deletedAt: null },
      include: PATIENT_DETAIL_INCLUDE,
    });
    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }
    if (doctorOnly) {
      if (!actor?.doctorId) {
        throw new ForbiddenException('Perfil médico no vinculado para consultar pacientes');
      }
      const linked = await this.prisma.patient.count({
        where: { id, deletedAt: null, ...this.buildDoctorPatientFilter(actor.doctorId) },
      });
      if (linked === 0) {
        throw new ForbiddenException(
          'Solo puede consultar pacientes asignados a su atención médica',
        );
      }
    }
    return this.serializePatient(patient);
  }

  async create(dto: CreatePatientDto, actor: AuthenticatedPrincipal, request: Request) {
    const birthDate = parseIsoCalendarDate(dto.birthDate);
    calculateAgeInLima(birthDate); // validates not future

    const normalizedId = normalizeAndValidateIdentifier(
      dto.identifierType,
      dto.identifierNumber,
      dto.issuingCountry,
    );

    const duplicateIdentifier = await this.prisma.patientIdentifier.findUnique({
      where: {
        identifierType_identifierNumber_issuingCountry: {
          identifierType: normalizedId.identifierType,
          identifierNumber: normalizedId.identifierNumber,
          issuingCountry: normalizedId.issuingCountry,
        },
      },
      include: {
        patient: { select: { id: true, medicalRecordNumber: true } },
      },
    });

    if (duplicateIdentifier) {
      throw new ConflictException({
        error: 'DUPLICATE_PATIENT_IDENTIFIER',
        message: `Ya existe un paciente registrado con ${normalizedId.identifierType} ${normalizedId.identifierNumber} (HC: ${duplicateIdentifier.patient.medicalRecordNumber})`,
      });
    }

    const medicalRecordNumber =
      dto.medicalRecordNumber?.trim().toUpperCase() || this.generateMedicalRecordNumber();

    const dupHc = await this.prisma.patient.findUnique({
      where: { medicalRecordNumber },
      select: { id: true },
    });
    if (dupHc) {
      throw new ConflictException({
        error: 'DUPLICATE_MEDICAL_RECORD_NUMBER',
        message: `El número de historia clínica '${medicalRecordNumber}' ya existe`,
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const patient = await tx.patient.create({
        data: {
          medicalRecordNumber,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          secondLastName: dto.secondLastName?.trim() ?? null,
          birthDate,
          biologicalSex: dto.biologicalSex,
          bloodType: dto.bloodType ?? null,
          maritalStatus: dto.maritalStatus?.trim() ?? null,
          occupation: dto.occupation?.trim() ?? null,
          phone: dto.phone?.trim() ?? null,
          whatsappPhone: dto.whatsappPhone?.trim() ?? null,
          whatsappOptIn: dto.whatsappOptIn ?? false,
          email: dto.email?.trim().toLowerCase() ?? null,
          ubigeoCode: dto.ubigeoCode?.trim() ?? null,
          addressLine: dto.addressLine?.trim() ?? null,
          isActive: true,
          createdByUserId: actor.userId,
        },
      });

      await tx.patientIdentifier.create({
        data: {
          patientId: patient.id,
          identifierType: normalizedId.identifierType,
          identifierNumber: normalizedId.identifierNumber,
          issuingCountry: normalizedId.issuingCountry,
          isPrimary: true,
          createdByUserId: actor.userId,
        },
      });

      for (const contact of dto.emergencyContacts ?? []) {
        await tx.patientContact.create({
          data: {
            patientId: patient.id,
            fullName: contact.fullName.trim(),
            relationship: contact.relationship.trim(),
            identifierType: contact.identifierType ?? null,
            identifierNumber: contact.identifierNumber?.trim().toUpperCase() ?? null,
            phone: contact.phone.trim(),
            email: contact.email?.trim().toLowerCase() ?? null,
            addressLine: contact.addressLine?.trim() ?? null,
            isEmergencyContact: contact.isEmergencyContact ?? true,
            isLegalRepresentative: contact.isLegalRepresentative ?? false,
            createdByUserId: actor.userId,
          },
        });
      }

      for (const allergy of dto.allergies ?? []) {
        await tx.patientAllergy.create({
          data: {
            patientId: patient.id,
            allergenType: allergy.allergenType,
            allergenName: allergy.allergenName.trim(),
            reactionDescription: allergy.reactionDescription?.trim() ?? null,
            severity: allergy.severity,
            clinicalStatus: allergy.clinicalStatus ?? ClinicalRecordStatus.ACTIVE,
            onsetDate: allergy.onsetDate ? parseIsoCalendarDate(allergy.onsetDate) : null,
            recordedByUserId: actor.userId,
          },
        });
      }

      for (const hist of dto.medicalHistories ?? []) {
        await tx.patientMedicalHistory.create({
          data: {
            patientId: patient.id,
            category: hist.category,
            conditionName: hist.conditionName.trim(),
            familyRelationship: hist.familyRelationship?.trim() ?? null,
            clinicalStatus: hist.clinicalStatus ?? ClinicalRecordStatus.ACTIVE,
            diagnosedYear: hist.diagnosedYear ?? null,
            notes: hist.notes?.trim() ?? null,
            recordedByUserId: actor.userId,
          },
        });
      }

      return tx.patient.findUniqueOrThrow({
        where: { id: patient.id },
        include: PATIENT_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_CREATED',
      entityName: 'patients',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        medicalRecordNumber: created.medicalRecordNumber,
        identifierType: normalizedId.identifierType,
        identifierNumber: normalizedId.identifierNumber,
      },
    });

    return this.serializePatient(created);
  }

  async update(id: string, dto: UpdatePatientDto, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.patient.findFirst({
      where: { id, deletedAt: null },
      include: PATIENT_DETAIL_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const nextBirthDate = dto.birthDate ? parseIsoCalendarDate(dto.birthDate) : undefined;
    if (nextBirthDate) {
      calculateAgeInLima(nextBirthDate);
    }

    const primaryId =
      existing.identifiers.find((item) => item.isPrimary) ?? existing.identifiers[0];
    let normalizedNextId = null;

    if (
      dto.identifierType !== undefined ||
      dto.identifierNumber !== undefined ||
      dto.issuingCountry !== undefined
    ) {
      const nextType = dto.identifierType ?? primaryId?.identifierType;
      const nextNum = dto.identifierNumber ?? primaryId?.identifierNumber;
      const nextCountry = dto.issuingCountry ?? primaryId?.issuingCountry ?? 'PER';
      if (!nextType || !nextNum) {
        throw new BadRequestException('Debe especificar tipo y número de documento válidos');
      }
      normalizedNextId = normalizeAndValidateIdentifier(nextType, nextNum, nextCountry);

      const dup = await this.prisma.patientIdentifier.findFirst({
        where: {
          patientId: { not: id },
          identifierType: normalizedNextId.identifierType,
          identifierNumber: normalizedNextId.identifierNumber,
          issuingCountry: normalizedNextId.issuingCountry,
        },
        select: { id: true },
      });
      if (dup) {
        throw new ConflictException({
          error: 'DUPLICATE_PATIENT_IDENTIFIER',
          message: `El documento ${normalizedNextId.identifierType} ${normalizedNextId.identifierNumber} ya está registrado en otro paciente`,
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (normalizedNextId && primaryId) {
        await tx.patientIdentifier.update({
          where: { id: primaryId.id },
          data: {
            identifierType: normalizedNextId.identifierType,
            identifierNumber: normalizedNextId.identifierNumber,
            issuingCountry: normalizedNextId.issuingCountry,
            updatedByUserId: actor.userId,
          },
        });
      }

      return tx.patient.update({
        where: { id },
        data: {
          ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
          ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
          ...(dto.secondLastName !== undefined
            ? { secondLastName: dto.secondLastName.trim() }
            : {}),
          ...(nextBirthDate !== undefined ? { birthDate: nextBirthDate } : {}),
          ...(dto.biologicalSex !== undefined ? { biologicalSex: dto.biologicalSex } : {}),
          ...(dto.bloodType !== undefined ? { bloodType: dto.bloodType } : {}),
          ...(dto.maritalStatus !== undefined ? { maritalStatus: dto.maritalStatus.trim() } : {}),
          ...(dto.occupation !== undefined ? { occupation: dto.occupation.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.whatsappPhone !== undefined ? { whatsappPhone: dto.whatsappPhone.trim() } : {}),
          ...(dto.whatsappOptIn !== undefined ? { whatsappOptIn: dto.whatsappOptIn } : {}),
          ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
          ...(dto.ubigeoCode !== undefined ? { ubigeoCode: dto.ubigeoCode.trim() } : {}),
          ...(dto.addressLine !== undefined ? { addressLine: dto.addressLine.trim() } : {}),
          updatedByUserId: actor.userId,
        },
        include: PATIENT_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_UPDATED',
      entityName: 'patients',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { medicalRecordNumber: updated.medicalRecordNumber },
    });

    return this.serializePatient(updated);
  }

  async updateStatus(
    id: string,
    dto: UpdatePatientStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.patient.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, isActive: true },
    });
    if (!existing) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const updated = await this.prisma.patient.update({
      where: { id },
      data: {
        isActive: dto.isActive,
        updatedByUserId: actor.userId,
      },
      include: PATIENT_DETAIL_INCLUDE,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_STATUS_CHANGED',
      entityName: 'patients',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { isActive: existing.isActive },
      newValues: { isActive: updated.isActive },
    });

    return this.serializePatient(updated);
  }

  async addContact(
    patientId: string,
    dto: CreatePatientContactDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    await this.ensurePatientExists(patientId);
    const created = await this.prisma.patientContact.create({
      data: {
        patientId,
        fullName: dto.fullName.trim(),
        relationship: dto.relationship.trim(),
        identifierType: dto.identifierType ?? null,
        identifierNumber: dto.identifierNumber?.trim().toUpperCase() ?? null,
        phone: dto.phone.trim(),
        email: dto.email?.trim().toLowerCase() ?? null,
        addressLine: dto.addressLine?.trim() ?? null,
        isEmergencyContact: dto.isEmergencyContact ?? true,
        isLegalRepresentative: dto.isLegalRepresentative ?? false,
        createdByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_CONTACT_ADDED',
      entityName: 'patient_contacts',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId },
    });

    return created;
  }

  async removeContact(
    patientId: string,
    contactId: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.patientContact.findFirst({
      where: { id: contactId, patientId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Contacto de emergencia no encontrado');
    }

    await this.prisma.patientContact.update({
      where: { id: contactId },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_CONTACT_REMOVED',
      entityName: 'patient_contacts',
      entityId: contactId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId },
    });

    return { message: 'Contacto eliminado lógicamente', id: contactId };
  }

  async addAllergy(
    patientId: string,
    dto: CreatePatientAllergyDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    await this.ensurePatientExists(patientId);
    const created = await this.prisma.patientAllergy.create({
      data: {
        patientId,
        allergenType: dto.allergenType,
        allergenName: dto.allergenName.trim(),
        reactionDescription: dto.reactionDescription?.trim() ?? null,
        severity: dto.severity,
        clinicalStatus: dto.clinicalStatus ?? ClinicalRecordStatus.ACTIVE,
        onsetDate: dto.onsetDate ? parseIsoCalendarDate(dto.onsetDate) : null,
        recordedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_ALLERGY_RECORDED',
      entityName: 'patient_allergies',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId, severity: created.severity },
    });

    return created;
  }

  async removeAllergy(
    patientId: string,
    allergyId: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.patientAllergy.findFirst({
      where: { id: allergyId, patientId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Registro de alergia no encontrado');
    }

    await this.prisma.patientAllergy.update({
      where: { id: allergyId },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_ALLERGY_REMOVED',
      entityName: 'patient_allergies',
      entityId: allergyId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId },
    });

    return { message: 'Alergia eliminada lógicamente', id: allergyId };
  }

  async addMedicalHistory(
    patientId: string,
    dto: CreatePatientMedicalHistoryDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    await this.ensurePatientExists(patientId);
    const created = await this.prisma.patientMedicalHistory.create({
      data: {
        patientId,
        category: dto.category,
        conditionName: dto.conditionName.trim(),
        familyRelationship: dto.familyRelationship?.trim() ?? null,
        clinicalStatus: dto.clinicalStatus ?? ClinicalRecordStatus.ACTIVE,
        diagnosedYear: dto.diagnosedYear ?? null,
        notes: dto.notes?.trim() ?? null,
        recordedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_MEDICAL_HISTORY_RECORDED',
      entityName: 'patient_medical_histories',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId, category: created.category },
    });

    return created;
  }

  async removeMedicalHistory(
    patientId: string,
    historyId: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.patientMedicalHistory.findFirst({
      where: { id: historyId, patientId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Antecedente clínico no encontrado');
    }

    await this.prisma.patientMedicalHistory.update({
      where: { id: historyId },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PATIENT_MEDICAL_HISTORY_REMOVED',
      entityName: 'patient_medical_histories',
      entityId: historyId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { patientId },
    });

    return { message: 'Antecedente eliminado lógicamente', id: historyId };
  }

  private async ensurePatientExists(patientId: string): Promise<void> {
    const exists = await this.prisma.patient.findFirst({
      where: { id: patientId, deletedAt: null },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Paciente no encontrado');
    }
  }
}
