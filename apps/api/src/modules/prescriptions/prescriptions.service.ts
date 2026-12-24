import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditOutcome,
  ClinicalDocumentType,
  ClinicalRecordStatus,
  ConsultationStatus,
  DocumentRelationTargetType,
  DocumentStatus,
  PrescriptionDocumentKind,
  Prisma,
} from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { MinioStorageService } from '../../core/storage/minio-storage.service';
import { toLimaParts } from '../appointments/lima-date.util';
import { AuditService } from '../audit/audit.service';
import { toDiagnosisTypeLabel } from '../consultations/clinical-calculations.util';
import { calculateAgeInLima, parseIsoCalendarDate } from '../patients/age.util';
import type { CreatePrescriptionDto, QueryPrescriptionsDto } from './dto/prescriptions.dto';
import { PrescriptionPdfService } from './prescription-pdf.service';

const PRESCRIPTION_INCLUDE = {
  patient: {
    include: {
      identifiers: {
        where: { deletedAt: null },
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
      },
      allergies: {
        where: { deletedAt: null, clinicalStatus: ClinicalRecordStatus.ACTIVE },
        select: { allergenName: true, severity: true },
      },
    },
  },
  doctor: {
    include: {
      user: { select: { firstName: true, lastName: true, secondLastName: true } },
      signatureFile: { select: { id: true, storageBucket: true, currentObjectKey: true } },
      doctorSpecialties: {
        where: { isActive: true },
        select: { specialtyId: true, specialtyRegistryCode: true },
      },
    },
  },
  consultation: {
    include: {
      specialty: { select: { id: true, code: true, name: true } },
      diagnoses: {
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
        include: { cie10: { select: { code: true, description: true } } },
      },
      vitalSigns: {
        orderBy: { recordedAt: 'desc' as const },
        take: 1,
      },
    },
  },
  items: { orderBy: { sortOrder: 'asc' as const } },
  dispensedByUser: {
    select: { id: true, username: true, firstName: true, lastName: true, secondLastName: true },
  },
  documents: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      document: {
        include: {
          file: {
            select: {
              id: true,
              storageBucket: true,
              currentObjectKey: true,
              originalFilename: true,
              checksumSha256: true,
              sizeBytes: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PrescriptionInclude;

type PrescriptionRow = Prisma.PrescriptionGetPayload<{ include: typeof PRESCRIPTION_INCLUDE }>;

function formatFullName(person: {
  firstName: string;
  lastName: string;
  secondLastName?: string | null;
}): string {
  return [person.firstName, person.lastName, person.secondLastName].filter(Boolean).join(' ');
}

function generatePrescriptionNumber(date: Date): string {
  const compact = toLimaParts(date).dateStr.replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `REC-${compact}-${suffix}`;
}

@Injectable()
export class PrescriptionsService {
  private readonly logger = new Logger(PrescriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly minioStorage: MinioStorageService,
    private readonly pdfService: PrescriptionPdfService,
    private readonly auditService: AuditService,
  ) {}

  private serializePrescription(row: PrescriptionRow) {
    const matchingSpec = row.doctor.doctorSpecialties.find(
      (ds) => ds.specialtyId === row.consultation.specialtyId,
    );
    const effectiveRne = row.doctor.rneNumber ?? matchingSpec?.specialtyRegistryCode ?? null;
    const primaryDoc = row.documents[0]?.document ?? null;

    return {
      id: row.id,
      prescriptionNumber: row.prescriptionNumber,
      consultationId: row.consultationId,
      status: row.status,
      issuedAt: row.issuedAt.toISOString(),
      validUntil: row.validUntil ? row.validUntil.toISOString().slice(0, 10) : null,
      generalIndications: row.generalIndications,
      patient: {
        id: row.patient.id,
        medicalRecordNumber: row.patient.medicalRecordNumber,
        fullName: formatFullName(row.patient),
        primaryDocument: row.patient.identifiers[0]?.identifierNumber ?? null,
      },
      pharmacyPaymentStatus: row.pharmacyPaymentStatus as
        | 'PENDING_PAYMENT'
        | 'PAID_READY'
        | 'DISPENSED',
      paidAt: row.paidAt?.toISOString() ?? null,
      dispensedAt: row.dispensedAt?.toISOString() ?? null,
      dispensedNotes: row.dispensedNotes ?? null,
      dispensedBy: row.dispensedByUser
        ? {
            id: row.dispensedByUser.id,
            fullName: formatFullName(row.dispensedByUser),
          }
        : null,
      doctor: {
        id: row.doctor.id,
        fullName: formatFullName(row.doctor.user),
        licenseType: row.doctor.professionalLicenseType,
        cmpNumber: row.doctor.cmpNumber,
        rneNumber: effectiveRne,
        signatureText: row.doctor.signatureText,
      },
      specialty: row.consultation.specialty,
      items: row.items.map((item) => ({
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
      document: primaryDoc
        ? {
            documentId: primaryDoc.id,
            documentCode: primaryDoc.documentCode,
            title: primaryDoc.title,
            checksumSha256: primaryDoc.file.checksumSha256,
            sizeBytes: Number(primaryDoc.file.sizeBytes),
            issuedAt: primaryDoc.issuedAt.toISOString(),
          }
        : null,
      pdfUrl: `/api/v1/prescriptions/${row.id}/pdf`,
      consent: {
        acknowledged: row.consentAcknowledged,
        acknowledgedAt: row.consentAcknowledgedAt?.toISOString() ?? null,
        text: row.consentText,
        checklist: row.consentChecklist,
        givenBy: row.consentGivenBy,
        signerName: row.consentSignerName,
        signerDocument: row.consentSignerDocument,
        signerRelation: row.consentSignerRelation,
        notes: row.consentNotes,
      },
    };
  }

  private async getClinicIdentity(): Promise<{
    name: string;
    subtitle: string;
    taglineVariant: string;
    establishedLabel: string;
    ruc: string | null;
    address: string | null;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
  }> {
    const metaRows = await this.prisma.systemMetadata.findMany({
      where: {
        key: {
          in: [
            'clinic_name',
            'clinic_subtitle',
            'clinic_tagline_variant',
            'clinic_established_label',
            'clinic_ruc',
            'clinic_address',
            'clinic_phone',
            'clinic_whatsapp',
            'clinic_email',
          ],
        },
      },
    });
    const map = new Map(metaRows.map((m) => [m.key, m.value]));
    return {
      name: map.get('clinic_name') || 'Centro Médico Cusco',
      subtitle: map.get('clinic_subtitle') ?? 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.',
      taglineVariant: map.get('clinic_tagline_variant') ?? 'tagline',
      establishedLabel: map.get('clinic_established_label') ?? 'DESDE 2026',
      ruc: map.get('clinic_ruc') || null,
      address: map.get('clinic_address') || null,
      phone: map.get('clinic_phone') || null,
      whatsapp: map.get('clinic_whatsapp') || null,
      email: map.get('clinic_email') || null,
    };
  }

  private async renderPdfFromRow(row: PrescriptionRow): Promise<Buffer> {
    const clinic = await this.getClinicIdentity();
    const primaryId =
      row.patient.identifiers.find((id) => id.isPrimary) ?? row.patient.identifiers[0] ?? null;
    const matchingSpec = row.doctor.doctorSpecialties.find(
      (ds) => ds.specialtyId === row.consultation.specialtyId,
    );
    const effectiveRne = row.doctor.rneNumber ?? matchingSpec?.specialtyRegistryCode ?? null;

    let signatureImageBuffer: Buffer | null = null;
    if (row.doctor.signatureFile) {
      try {
        signatureImageBuffer = await this.minioStorage.getDocumentBuffer({
          bucket: row.doctor.signatureFile.storageBucket,
          objectKey: row.doctor.signatureFile.currentObjectKey,
        });
      } catch {
        signatureImageBuffer = null;
      }
    }

    const latestVital = row.consultation.vitalSigns[0] ?? null;

    return this.pdfService.generatePdfBuffer({
      clinic,
      prescriptionNumber: row.prescriptionNumber,
      isPaidInPharmacy:
        row.pharmacyPaymentStatus === 'PAID_READY' || row.pharmacyPaymentStatus === 'DISPENSED',
      issuedAt: row.issuedAt,
      validUntil: row.validUntil ? row.validUntil.toISOString().slice(0, 10) : null,
      generalIndications: row.generalIndications,
      nextControlDate: row.consultation.nextControlDate
        ? row.consultation.nextControlDate.toISOString().slice(0, 10)
        : null,
      patient: {
        fullName: formatFullName(row.patient),
        medicalRecordNumber: row.patient.medicalRecordNumber,
        documentLabel: primaryId
          ? `${primaryId.identifierType}: ${primaryId.identifierNumber}`
          : 'Sin documento',
        ageLabel: calculateAgeInLima(row.patient.birthDate).label,
        biologicalSex: row.patient.biologicalSex,
        activeAllergies: row.patient.allergies.map((a) => a.allergenName),
      },
      doctor: {
        fullName: formatFullName(row.doctor.user),
        specialtyName: row.consultation.specialty.name,
        licenseType: row.doctor.professionalLicenseType,
        cmpNumber: row.doctor.cmpNumber,
        rneNumber: effectiveRne,
        signatureText: row.doctor.signatureText,
        signatureImageBuffer,
      },
      vitalSigns: latestVital
        ? {
            weightKg: latestVital.weightKg !== null ? Number(latestVital.weightKg) : null,
            heightCm: latestVital.heightCm !== null ? Number(latestVital.heightCm) : null,
            bmi: latestVital.bmi !== null ? Number(latestVital.bmi) : null,
            systolicBpMmhg: latestVital.systolicBpMmhg,
            diastolicBpMmhg: latestVital.diastolicBpMmhg,
            heartRateBpm: latestVital.heartRateBpm,
            respiratoryRateRpm: latestVital.respiratoryRateRpm,
            temperatureCelsius:
              latestVital.temperatureCelsius !== null
                ? Number(latestVital.temperatureCelsius)
                : null,
            oxygenSaturationPct:
              latestVital.oxygenSaturationPct !== null
                ? Number(latestVital.oxygenSaturationPct)
                : null,
          }
        : null,
      diagnoses: row.consultation.diagnoses.map((d) => ({
        code: d.cie10.code,
        description: d.cie10.description,
        typeLabel: toDiagnosisTypeLabel(d.diagnosisType),
      })),
      items: row.items.map((item) => ({
        sortOrder: item.sortOrder,
        medicationName: item.medicationNameSnapshot ?? item.dciDescription,
        commercialName: item.commercialNameSnapshot,
        presentation: item.presentationSnapshot,
        concentration: item.concentrationSnapshot,
        pharmaceuticalForm: item.pharmaceuticalFormSnapshot,
        dose: item.dose,
        frequency: item.frequency,
        duration: item.duration,
        administrationRoute: item.administrationRoute,
        totalQuantity: Number(item.totalQuantity),
        quantityUnit: item.quantityUnit,
        instructions: item.instructions,
      })),
      consent: {
        acknowledged: row.consentAcknowledged,
        acknowledgedAt: row.consentAcknowledgedAt,
        text: row.consentText,
        checklist:
          row.consentChecklist && typeof row.consentChecklist === 'object'
            ? (row.consentChecklist as Record<string, boolean>)
            : null,
        givenBy: row.consentGivenBy,
        signerName: row.consentSignerName,
        signerDocument: row.consentSignerDocument,
        signerRelation: row.consentSignerRelation,
        notes: row.consentNotes,
      },
    });
  }

  private async archivePdfDocument(
    row: PrescriptionRow,
    pdfBuffer: Buffer,
    actor: AuthenticatedPrincipal,
  ): Promise<void> {
    const lima = toLimaParts(row.issuedAt);
    const [yyyy, mm] = lima.dateStr.split('-');
    const objectKey = `prescriptions/${yyyy}/${mm}/${row.prescriptionNumber}.pdf`;
    const checksumSha256 = createHash('sha256').update(pdfBuffer).digest('hex');

    try {
      const stored = await this.minioStorage.putDocument({
        objectKey,
        buffer: pdfBuffer,
        mimeType: 'application/pdf',
      });

      await this.prisma.$transaction(async (tx) => {
        const fileObj = await tx.fileObject.create({
          data: {
            storageBucket: stored.bucket,
            currentObjectKey: stored.objectKey,
            originalFilename: `Receta-${row.prescriptionNumber}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: BigInt(pdfBuffer.length),
            checksumSha256,
            currentVersionNumber: 1,
            isConfidential: true,
            uploadedByUserId: actor.userId,
          },
        });

        await tx.fileVersion.create({
          data: {
            fileId: fileObj.id,
            versionNumber: 1,
            storageBucket: stored.bucket,
            storageObjectKey: stored.objectKey,
            mimeType: 'application/pdf',
            sizeBytes: BigInt(pdfBuffer.length),
            checksumSha256,
            changeNotes: `Emisión inicial de receta ${row.prescriptionNumber}`,
            uploadedByUserId: actor.userId,
          },
        });

        const doc = await tx.clinicalDocument.create({
          data: {
            documentCode: `DOC-${row.prescriptionNumber}`,
            patientId: row.patientId,
            fileId: fileObj.id,
            documentType: ClinicalDocumentType.PRESCRIPTION_DOCUMENT,
            title: `Receta Médica ${row.prescriptionNumber}`,
            description: `Receta emitida en consulta ${row.consultation.consultationCode}`,
            status: DocumentStatus.FINAL,
            issuedAt: row.issuedAt,
            issuedByUserId: actor.userId,
            createdByUserId: actor.userId,
          },
        });

        await tx.prescriptionDocument.create({
          data: {
            prescriptionId: row.id,
            documentId: doc.id,
            kind: PrescriptionDocumentKind.SIGNED_RECIPE,
            createdByUserId: actor.userId,
          },
        });

        await tx.documentRelation.create({
          data: {
            documentId: doc.id,
            targetType: DocumentRelationTargetType.PRESCRIPTION,
            prescriptionId: row.id,
            relationRole: 'PRIMARY',
            createdByUserId: actor.userId,
          },
        });
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `No se pudo archivar el PDF de ${row.prescriptionNumber} en MinIO (se generará bajo demanda): ${msg}`,
      );
    }
  }

  async createPrescription(
    dto: CreatePrescriptionDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { id: dto.consultationId, deletedAt: null },
      select: { id: true, patientId: true, doctorId: true, status: true },
    });

    if (!consultation) {
      throw new NotFoundException('Consulta médica no encontrada');
    }

    const isAdmin = actor.roles.includes('ADMIN');
    if (!isAdmin && actor.doctorId !== consultation.doctorId) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'PRESCRIPTION_CREATE_DENIED',
        entityName: 'consultations',
        entityId: consultation.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { assignedDoctorId: consultation.doctorId, actorDoctorId: actor.doctorId },
      });
      throw new ForbiddenException({
        error: 'CONSULTATION_ACCESS_DENIED',
        message: 'Solo el médico tratante asignado a la consulta puede emitir recetas médicas',
      });
    }

    if (consultation.status === ConsultationStatus.CANCELLED) {
      throw new ConflictException('No se pueden emitir recetas para una consulta cancelada');
    }

    const validUntil = dto.validUntil ? parseIsoCalendarDate(dto.validUntil) : null;
    const now = new Date();
    const prescriptionNumber = generatePrescriptionNumber(now);

    const createdRow = await this.prisma.$transaction(async (tx) => {
      const medicationIds = dto.items
        .map((i) => i.medicationId)
        .filter((id): id is string => Boolean(id));

      const catalogMeds =
        medicationIds.length > 0
          ? await tx.medication.findMany({
              where: { id: { in: medicationIds }, deletedAt: null },
            })
          : [];
      const catalogMap = new Map(catalogMeds.map((m) => [m.id, m]));

      const preparedItems = dto.items.map((item, idx) => {
        const catalogMed = item.medicationId ? catalogMap.get(item.medicationId) : undefined;
        if (item.medicationId && !catalogMed) {
          throw new BadRequestException(
            `El medicamento seleccionado (${item.medicationId}) no existe en el catálogo`,
          );
        }

        const medName = (catalogMed?.genericName ?? item.medicationName ?? '').trim();
        const commercialName =
          (catalogMed?.commercialName ?? item.commercialName ?? '').trim() || null;
        const presentation = (catalogMed?.presentation ?? item.presentation ?? '').trim() || null;
        const concentration =
          (catalogMed?.concentration ?? item.concentration ?? '').trim() || null;
        const pharmForm =
          (catalogMed?.pharmaceuticalForm ?? item.pharmaceuticalForm ?? '').trim() || null;
        const route = (item.administrationRoute || catalogMed?.administrationRoute || '').trim();

        if (!medName) {
          throw new BadRequestException(
            `Ítem #${idx + 1}: debe seleccionar un medicamento del catálogo o indicar el nombre del medicamento`,
          );
        }

        const dciDescription = [
          medName,
          concentration,
          pharmForm,
          presentation ? `(${presentation})` : null,
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 250);

        return {
          medicationId: catalogMed?.id ?? null,
          medicationCodeSnapshot: catalogMed?.code ?? null,
          medicationNameSnapshot: medName.slice(0, 200),
          commercialNameSnapshot: commercialName ? commercialName.slice(0, 200) : null,
          presentationSnapshot: presentation ? presentation.slice(0, 150) : null,
          concentrationSnapshot: concentration ? concentration.slice(0, 100) : null,
          pharmaceuticalFormSnapshot: pharmForm ? pharmForm.slice(0, 100) : null,
          dciDescription,
          dose: item.dose.trim(),
          frequency: item.frequency.trim(),
          administrationRoute: route.slice(0, 80),
          duration: item.duration.trim(),
          totalQuantity: item.totalQuantity,
          quantityUnit: item.quantityUnit.trim(),
          instructions: item.instructions?.trim() || null,
          sortOrder: idx + 1,
        };
      });

      const defaultConsentText =
        'Declaro haber recibido explicación clara y comprensible sobre mi diagnóstico, el tratamiento indicado (dosis, horarios, vía y duración), posibles efectos adversos y signos de alarma, habiendo absuelto todas mis dudas. Me comprometo a seguir las indicaciones y acudir a control o emergencia si presento signos de alarma.';
      const consentAck = dto.consentAcknowledged ?? false;

      const prescription = await tx.prescription.create({
        data: {
          prescriptionNumber,
          consultationId: consultation.id,
          patientId: consultation.patientId,
          doctorId: consultation.doctorId,
          issuedAt: now,
          validUntil,
          generalIndications: dto.generalIndications?.trim() || null,
          consentAcknowledged: consentAck,
          consentAcknowledgedAt: consentAck ? now : null,
          consentText: dto.consentText?.trim() || defaultConsentText,
          consentChecklist: dto.consentChecklist
            ? (dto.consentChecklist as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          consentGivenBy: dto.consentGivenBy?.trim() || (consentAck ? 'PATIENT' : null),
          consentSignerName: dto.consentSignerName?.trim() || null,
          consentSignerDocument: dto.consentSignerDocument?.trim() || null,
          consentSignerRelation: dto.consentSignerRelation?.trim() || null,
          consentNotes: dto.consentNotes?.trim() || null,
          createdByUserId: actor.userId,
          items: {
            create: preparedItems,
          },
        },
        include: PRESCRIPTION_INCLUDE,
      });

      return prescription;
    });

    // Generar PDF y archivarlo en MinIO + tablas de documentos clínicos
    const pdfBuffer = await this.renderPdfFromRow(createdRow);
    await this.archivePdfDocument(createdRow, pdfBuffer, actor);

    const refreshed = await this.prisma.prescription.findUniqueOrThrow({
      where: { id: createdRow.id },
      include: PRESCRIPTION_INCLUDE,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PRESCRIPTION_ISSUED',
      entityName: 'prescriptions',
      entityId: refreshed.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        prescriptionNumber: refreshed.prescriptionNumber,
        consultationId: refreshed.consultationId,
        itemsCount: refreshed.items.length,
        archivedPdf: refreshed.documents.length > 0,
      },
    });

    return this.serializePrescription(refreshed);
  }

  private isDoctorScoped(actor?: AuthenticatedPrincipal): boolean {
    if (!actor) return false;
    return !actor.roles.includes('ADMIN') && actor.roles.includes('MEDICO');
  }

  async listPrescriptions(query: QueryPrescriptionsDto, actor?: AuthenticatedPrincipal) {
    const doctorScoped = this.isDoctorScoped(actor);
    if (doctorScoped && !actor?.doctorId) {
      return {
        items: [],
        meta: { page: query.page, pageSize: query.pageSize, totalItems: 0, totalPages: 1 },
      };
    }
    const effectiveDoctorId = doctorScoped ? actor!.doctorId! : query.doctorId;

    // Farmacia (sin rol Admin ni Médico ni Caja) SOLO puede ver recetas ya PAGADAS en Caja
    const isPharmacyOnly =
      Boolean(actor) &&
      !actor!.roles.includes('ADMIN') &&
      !actor!.permissions.includes('consultations.write') &&
      !actor!.permissions.includes('payments.manage') &&
      actor!.permissions.includes('pharmacy.dispense');

    const q = query.q?.trim();
    const where: Prisma.PrescriptionWhereInput = {
      deletedAt: null,
      ...(isPharmacyOnly ? { pharmacyPaymentStatus: { in: ['PAID_READY', 'DISPENSED'] } } : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
      ...(effectiveDoctorId ? { doctorId: effectiveDoctorId } : {}),
      ...(q
        ? {
            OR: [
              { prescriptionNumber: { contains: q, mode: 'insensitive' } },
              { patient: { firstName: { contains: q, mode: 'insensitive' } } },
              { patient: { lastName: { contains: q, mode: 'insensitive' } } },
              { patient: { medicalRecordNumber: { contains: q, mode: 'insensitive' } } },
              {
                patient: {
                  identifiers: {
                    some: { deletedAt: null, identifierNumber: { contains: q, mode: 'insensitive' } },
                  },
                },
              },
              { doctor: { user: { firstName: { contains: q, mode: 'insensitive' } } } },
              { doctor: { user: { lastName: { contains: q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({
        where,
        include: PRESCRIPTION_INCLUDE,
        orderBy: { issuedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return {
      items: rows.map((r) => this.serializePrescription(r)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async listByConsultation(consultationId: string, actor?: AuthenticatedPrincipal) {
    const doctorScoped = this.isDoctorScoped(actor);
    if (doctorScoped && !actor?.doctorId) {
      return [];
    }
    const rows = await this.prisma.prescription.findMany({
      where: {
        consultationId,
        deletedAt: null,
        ...(doctorScoped ? { doctorId: actor!.doctorId! } : {}),
      },
      include: PRESCRIPTION_INCLUDE,
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map((r) => this.serializePrescription(r));
  }

  async getById(id: string, actor?: AuthenticatedPrincipal) {
    const row = await this.prisma.prescription.findFirst({
      where: { id, deletedAt: null },
      include: PRESCRIPTION_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Receta médica no encontrada');
    }
    if (this.isDoctorScoped(actor) && row.doctorId !== actor?.doctorId) {
      throw new ForbiddenException(
        'Solo el médico prescriptor o un administrador puede consultar esta receta médica',
      );
    }
    return this.serializePrescription(row);
  }

  async getPrescriptionPdf(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const row = await this.prisma.prescription.findFirst({
      where: { id, deletedAt: null },
      include: PRESCRIPTION_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Receta médica no encontrada');
    }
    if (this.isDoctorScoped(actor) && row.doctorId !== actor.doctorId) {
      throw new ForbiddenException(
        'Solo el médico prescriptor o un administrador puede descargar el PDF de esta receta',
      );
    }

    // Renderizar siempre con la plantilla clínica vigente a partir de los snapshots
    // inmutables de la receta, asegurando mejoras de formato incluso en recetas previas.
    const buffer = await this.renderPdfFromRow(row);
    const archivedFile = row.documents[0]?.document.file;
    if (!archivedFile) {
      await this.archivePdfDocument(row, buffer, actor);
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PRESCRIPTION_PDF_DOWNLOADED',
      entityName: 'prescriptions',
      entityId: row.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { prescriptionNumber: row.prescriptionNumber },
    });

    return {
      filename: `Receta-${row.prescriptionNumber}.pdf`,
      buffer,
    };
  }

  async markPrescriptionPaid(
    id: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const row = await this.prisma.prescription.findFirst({
      where: { id, deletedAt: null },
    });
    if (!row) {
      throw new NotFoundException('Receta médica no encontrada');
    }
    const nextStatus =
      row.pharmacyPaymentStatus === 'DISPENSED' ? 'DISPENSED' : 'PAID_READY';
    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        pharmacyPaymentStatus: nextStatus,
        paidAt: row.paidAt ?? new Date(),
        updatedByUserId: actor.userId,
      },
      include: PRESCRIPTION_INCLUDE,
    });
    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PRESCRIPTION_MARKED_PAID',
      entityName: 'prescriptions',
      entityId: row.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { pharmacyPaymentStatus: nextStatus },
    });
    return this.serializePrescription(updated);
  }

  async dispensePrescription(
    id: string,
    notes: string | undefined,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const row = await this.prisma.prescription.findFirst({
      where: { id, deletedAt: null },
    });
    if (!row) {
      throw new NotFoundException('Receta médica no encontrada');
    }
    if (row.pharmacyPaymentStatus === 'PENDING_PAYMENT') {
      throw new ConflictException({
        code: 'PRESCRIPTION_NOT_PAID',
        message:
          'Esta receta aún no ha sido cobrada en Caja. El paciente debe pagar primero en Recepción/Caja antes de recibir los medicamentos.',
      });
    }
    if (row.pharmacyPaymentStatus === 'DISPENSED') {
      throw new ConflictException({
        code: 'PRESCRIPTION_ALREADY_DISPENSED',
        message: 'Los medicamentos de esta receta ya fueron entregados previamente.',
      });
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        pharmacyPaymentStatus: 'DISPENSED',
        dispensedAt: new Date(),
        dispensedByUserId: actor.userId,
        dispensedNotes: notes?.trim() || null,
        updatedByUserId: actor.userId,
      },
      include: PRESCRIPTION_INCLUDE,
    });
    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PRESCRIPTION_DISPENSED',
      entityName: 'prescriptions',
      entityId: row.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        pharmacyPaymentStatus: 'DISPENSED',
        dispensedNotes: updated.dispensedNotes,
      },
    });
    return this.serializePrescription(updated);
  }
}
