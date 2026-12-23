import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AncillaryResultStatus,
  AuditOutcome,
  ClinicalDocumentType,
  DocumentRelationTargetType,
  DocumentStatus,
  Prisma,
} from '@prisma/client';
import type { Request } from 'express';
import type { ApiEnv } from '@clinica/validations';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { ObjectStoragePort } from '../../core/storage/object-storage.port';
import { toLimaParts } from '../appointments/lima-date.util';
import { AuditService } from '../audit/audit.service';
import type {
  DeleteDocumentDto,
  LinkDocumentRelationDto,
  QueryDocumentsDto,
  UploadDocumentDto,
  UploadDocumentVersionDto,
} from './dto/documents.dto';
import {
  buildUniqueInternalObjectKey,
  inspectAndValidateUploadedFile,
} from './file-inspection.util';

export interface UploadedBinaryFile {
  buffer: Buffer;
  originalname: string;
  mimetype?: string;
}

const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  secondLastName: true,
} satisfies Prisma.UserSelect;

const DOCUMENT_INCLUDE = {
  file: {
    include: {
      uploadedByUser: { select: USER_SUMMARY_SELECT },
      versions: {
        orderBy: { versionNumber: 'asc' as const },
        include: { uploadedByUser: { select: USER_SUMMARY_SELECT } },
      },
    },
  },
  issuedByUser: { select: USER_SUMMARY_SELECT },
  createdByUser: { select: USER_SUMMARY_SELECT },
  updatedByUser: { select: USER_SUMMARY_SELECT },
  relations: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.ClinicalDocumentInclude;

type DocumentRow = Prisma.ClinicalDocumentGetPayload<{ include: typeof DOCUMENT_INCLUDE }>;

const CLINICAL_CONSULTATION_DOC_TYPES = new Set<ClinicalDocumentType>([
  ClinicalDocumentType.CONSULTATION_SUMMARY,
  ClinicalDocumentType.PRESCRIPTION_DOCUMENT,
  ClinicalDocumentType.MEDICAL_CERTIFICATE,
]);

const ANCILLARY_AND_CLINICAL_ATTACHMENT_TYPES = new Set<ClinicalDocumentType>([
  ClinicalDocumentType.ANCILLARY_ORDER_SLIP,
  ClinicalDocumentType.ANCILLARY_RESULT_REPORT,
  ClinicalDocumentType.EXTERNAL_MEDICAL_RECORD,
  ClinicalDocumentType.INFORMED_CONSENT,
]);

function formatUser(
  u: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
  } | null,
) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    fullName: [u.firstName, u.lastName, u.secondLastName].filter(Boolean).join(' '),
  };
}

function generateDocumentCode(now: Date): string {
  const compact = toLimaParts(now).dateStr.replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `DOC-${compact}-${suffix}`;
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStoragePort,
    private readonly configService: ConfigService<ApiEnv, true>,
    private readonly auditService: AuditService,
  ) {}

  private getMaxUploadBytes(): number {
    const mb = this.configService.get('MAX_UPLOAD_FILE_SIZE_MB', { infer: true });
    return mb * 1024 * 1024;
  }

  private canPrincipalReadDocumentType(
    actor: AuthenticatedPrincipal,
    documentType: ClinicalDocumentType,
  ): boolean {
    if (actor.roles.includes('ADMIN')) return true;
    const perms = new Set(actor.permissions);
    if (!perms.has('documents.read')) return false;

    if (CLINICAL_CONSULTATION_DOC_TYPES.has(documentType)) {
      return perms.has('consultations.read') || perms.has('prescriptions.manage');
    }
    if (ANCILLARY_AND_CLINICAL_ATTACHMENT_TYPES.has(documentType)) {
      return (
        perms.has('ancillary_results.read') ||
        perms.has('ancillary_orders.read') ||
        perms.has('consultations.read')
      );
    }
    return true;
  }

  private async assertCanReadDocument(
    actor: AuthenticatedPrincipal,
    doc: { id: string; documentType: ClinicalDocumentType },
    request: Request,
  ): Promise<void> {
    if (!this.canPrincipalReadDocumentType(actor, doc.documentType)) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'DOCUMENT_ACCESS_DENIED',
        entityName: 'documents',
        entityId: doc.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { documentType: doc.documentType },
      });
      throw new ForbiddenException({
        error: 'CLINICAL_DOCUMENT_ACCESS_DENIED',
        message:
          'No cuenta con autorización clínica para acceder o descargar este documento privado',
      });
    }
  }

  serializeDocument(row: DocumentRow) {
    return {
      id: row.id,
      documentCode: row.documentCode,
      patientId: row.patientId,
      documentType: row.documentType,
      title: row.title,
      description: row.description,
      status: row.status,
      issuedAt: row.issuedAt.toISOString(),
      isConfidential: row.file.isConfidential,
      originalFilename: row.file.originalFilename,
      mimeType: row.file.mimeType,
      sizeBytes: Number(row.file.sizeBytes),
      checksumSha256: row.file.checksumSha256,
      currentVersionNumber: row.file.currentVersionNumber,
      uploadedBy: formatUser(row.file.uploadedByUser),
      createdBy: formatUser(row.createdByUser),
      updatedBy: formatUser(row.updatedByUser),
      versions: row.file.versions.map((v) => ({
        versionNumber: v.versionNumber,
        mimeType: v.mimeType,
        sizeBytes: Number(v.sizeBytes),
        checksumSha256: v.checksumSha256,
        changeNotes: v.changeNotes,
        uploadedBy: formatUser(v.uploadedByUser),
        createdAt: v.createdAt.toISOString(),
        downloadPath: `/api/v1/documents/${row.id}/versions/${v.versionNumber}/download`,
      })),
      relations: row.relations.map((r) => ({
        id: r.id,
        targetType: r.targetType,
        patientId: r.patientId,
        appointmentId: r.appointmentId,
        consultationId: r.consultationId,
        prescriptionId: r.prescriptionId,
        ancillaryOrderId: r.ancillaryOrderId,
        ancillaryResultId: r.ancillaryResultId,
        paymentId: r.paymentId,
        relationRole: r.relationRole,
      })),
      downloadPath: `/api/v1/documents/${row.id}/download`,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private buildRelationCreateInput(
    documentId: string,
    targetType: DocumentRelationTargetType,
    targetId: string,
    relationRole: string,
    actorUserId: string,
  ): Prisma.DocumentRelationUncheckedCreateInput {
    const base: Prisma.DocumentRelationUncheckedCreateInput = {
      documentId,
      targetType,
      relationRole,
      createdByUserId: actorUserId,
    };
    switch (targetType) {
      case DocumentRelationTargetType.PATIENT:
        return { ...base, patientId: targetId };
      case DocumentRelationTargetType.APPOINTMENT:
        return { ...base, appointmentId: targetId };
      case DocumentRelationTargetType.CONSULTATION:
        return { ...base, consultationId: targetId };
      case DocumentRelationTargetType.PRESCRIPTION:
        return { ...base, prescriptionId: targetId };
      case DocumentRelationTargetType.ANCILLARY_ORDER:
        return { ...base, ancillaryOrderId: targetId };
      case DocumentRelationTargetType.ANCILLARY_RESULT:
        return { ...base, ancillaryResultId: targetId };
      case DocumentRelationTargetType.PAYMENT:
        return { ...base, paymentId: targetId };
    }
  }

  async uploadDocument(
    file: UploadedBinaryFile | undefined,
    dto: UploadDocumentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo (PDF, JPG, JPEG o PNG)');
    }

    const inspected = inspectAndValidateUploadedFile({
      buffer: file.buffer,
      originalFilename: file.originalname,
      declaredMimeType: file.mimetype,
      maxSizeBytes: this.getMaxUploadBytes(),
    });

    const documentType = dto.documentType ?? ClinicalDocumentType.ANCILLARY_RESULT_REPORT;

    // Resolver paciente automáticamente desde entidades clínicas si no se envió explícitamente
    let resolvedPatientId = dto.patientId ?? null;
    let resolvedConsultationId = dto.consultationId ?? null;
    let resolvedOrderId = dto.ancillaryOrderId ?? null;

    if (dto.ancillaryResultId) {
      const resRow = await this.prisma.ancillaryResult.findFirst({
        where: { id: dto.ancillaryResultId, deletedAt: null },
        select: { id: true, patientId: true, ancillaryOrderId: true, consultationId: true },
      });
      if (!resRow) throw new NotFoundException('Resultado auxiliar no encontrado');
      resolvedPatientId = resolvedPatientId ?? resRow.patientId;
      resolvedOrderId = resolvedOrderId ?? resRow.ancillaryOrderId;
      resolvedConsultationId = resolvedConsultationId ?? resRow.consultationId;
    }

    if (resolvedOrderId) {
      const ordRow = await this.prisma.ancillaryOrder.findFirst({
        where: { id: resolvedOrderId, deletedAt: null },
        select: { id: true, patientId: true, consultationId: true },
      });
      if (!ordRow) throw new NotFoundException('Orden auxiliar no encontrada');
      resolvedPatientId = resolvedPatientId ?? ordRow.patientId;
      resolvedConsultationId = resolvedConsultationId ?? ordRow.consultationId;
    }

    if (resolvedConsultationId) {
      const consRow = await this.prisma.consultation.findFirst({
        where: { id: resolvedConsultationId, deletedAt: null },
        select: { id: true, patientId: true },
      });
      if (!consRow) throw new NotFoundException('Consulta médica no encontrada');
      resolvedPatientId = resolvedPatientId ?? consRow.patientId;
    }

    if (dto.appointmentId) {
      const apptRow = await this.prisma.appointment.findFirst({
        where: { id: dto.appointmentId, deletedAt: null },
        select: { id: true, patientId: true },
      });
      if (!apptRow) throw new NotFoundException('Cita médica no encontrada');
      resolvedPatientId = resolvedPatientId ?? apptRow.patientId;
    }

    if (resolvedPatientId) {
      const pat = await this.prisma.patient.findFirst({
        where: { id: resolvedPatientId, deletedAt: null },
        select: { id: true },
      });
      if (!pat) throw new NotFoundException('Paciente no encontrado');
    }

    const now = new Date();
    const fileId = randomUUID();
    const targetBucket = ANCILLARY_AND_CLINICAL_ATTACHMENT_TYPES.has(documentType)
      ? this.storage.getAttachmentsBucket()
      : this.storage.getDocumentsBucket();
    const objectKey = buildUniqueInternalObjectKey({
      categoryFolder: documentType.toLowerCase(),
      fileId,
      versionNumber: 1,
      canonicalExtension: inspected.canonicalExtension,
      date: now,
    });

    const stored = await this.storage.putDocument({
      bucket: targetBucket,
      objectKey,
      buffer: file.buffer,
      mimeType: inspected.canonicalMimeType,
    });

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.fileObject.create({
        data: {
          id: fileId,
          storageBucket: stored.bucket,
          currentObjectKey: stored.objectKey,
          originalFilename: inspected.sanitizedFilename,
          mimeType: inspected.canonicalMimeType,
          sizeBytes: BigInt(inspected.sizeBytes),
          checksumSha256: inspected.checksumSha256,
          currentVersionNumber: 1,
          isConfidential: dto.isConfidential ?? true,
          uploadedByUserId: actor.userId,
        },
      });

      await tx.fileVersion.create({
        data: {
          fileId,
          versionNumber: 1,
          storageBucket: stored.bucket,
          storageObjectKey: stored.objectKey,
          mimeType: inspected.canonicalMimeType,
          sizeBytes: BigInt(inspected.sizeBytes),
          checksumSha256: inspected.checksumSha256,
          changeNotes: 'Carga inicial (v1)',
          uploadedByUserId: actor.userId,
        },
      });

      const doc = await tx.clinicalDocument.create({
        data: {
          documentCode: generateDocumentCode(now),
          patientId: resolvedPatientId,
          fileId,
          documentType,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          status: DocumentStatus.FINAL,
          issuedAt: now,
          issuedByUserId: actor.userId,
          createdByUserId: actor.userId,
        },
      });

      // Crear filas individuales en document_relations cumpliendo el Arco Exclusivo (exactamente 1 FK por fila)
      const relationsToCreate: Array<{
        targetType: DocumentRelationTargetType;
        targetId: string;
        role: string;
      }> = [];

      if (dto.ancillaryResultId) {
        relationsToCreate.push({
          targetType: DocumentRelationTargetType.ANCILLARY_RESULT,
          targetId: dto.ancillaryResultId,
          role: 'PRIMARY',
        });
      }
      if (resolvedOrderId) {
        relationsToCreate.push({
          targetType: DocumentRelationTargetType.ANCILLARY_ORDER,
          targetId: resolvedOrderId,
          role: dto.ancillaryResultId ? 'RESULT_ATTACHMENT' : 'ORDER_ATTACHMENT',
        });
      }
      if (resolvedConsultationId) {
        relationsToCreate.push({
          targetType: DocumentRelationTargetType.CONSULTATION,
          targetId: resolvedConsultationId,
          role: 'CLINICAL_ATTACHMENT',
        });
      }
      if (dto.appointmentId) {
        relationsToCreate.push({
          targetType: DocumentRelationTargetType.APPOINTMENT,
          targetId: dto.appointmentId,
          role: 'ATTACHMENT',
        });
      }
      if (resolvedPatientId) {
        relationsToCreate.push({
          targetType: DocumentRelationTargetType.PATIENT,
          targetId: resolvedPatientId,
          role: 'PATIENT_RECORD',
        });
      }

      for (const rel of relationsToCreate) {
        await tx.documentRelation.create({
          data: this.buildRelationCreateInput(
            doc.id,
            rel.targetType,
            rel.targetId,
            rel.role,
            actor.userId,
          ),
        });
      }

      return tx.clinicalDocument.findUniqueOrThrow({
        where: { id: doc.id },
        include: DOCUMENT_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCUMENT_UPLOADED',
      entityName: 'documents',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        documentCode: created.documentCode,
        documentType: created.documentType,
        mimeType: inspected.canonicalMimeType,
        sizeBytes: inspected.sizeBytes,
        checksumSha256: inspected.checksumSha256,
        version: 1,
      },
    });

    return this.serializeDocument(created);
  }

  async uploadNewVersion(
    documentId: string,
    file: UploadedBinaryFile | undefined,
    dto: UploadDocumentVersionDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo válido para la nueva versión');
    }

    const existing = await this.prisma.clinicalDocument.findFirst({
      where: { id: documentId, deletedAt: null },
      include: { file: true },
    });
    if (!existing || existing.status === DocumentStatus.REVOKED) {
      throw new NotFoundException('Documento no encontrado o revocado');
    }

    const inspected = inspectAndValidateUploadedFile({
      buffer: file.buffer,
      originalFilename: file.originalname,
      declaredMimeType: file.mimetype,
      maxSizeBytes: this.getMaxUploadBytes(),
    });

    const nextVersion = existing.file.currentVersionNumber + 1;
    const objectKey = buildUniqueInternalObjectKey({
      categoryFolder: existing.documentType.toLowerCase(),
      fileId: existing.file.id,
      versionNumber: nextVersion,
      canonicalExtension: inspected.canonicalExtension,
    });

    const stored = await this.storage.putDocument({
      bucket: existing.file.storageBucket,
      objectKey,
      buffer: file.buffer,
      mimeType: inspected.canonicalMimeType,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.fileVersion.create({
        data: {
          fileId: existing.file.id,
          versionNumber: nextVersion,
          storageBucket: stored.bucket,
          storageObjectKey: stored.objectKey,
          mimeType: inspected.canonicalMimeType,
          sizeBytes: BigInt(inspected.sizeBytes),
          checksumSha256: inspected.checksumSha256,
          changeNotes: dto.changeNotes?.trim() || `Actualización versión v${nextVersion}`,
          uploadedByUserId: actor.userId,
        },
      });

      await tx.fileObject.update({
        where: { id: existing.file.id },
        data: {
          currentObjectKey: stored.objectKey,
          originalFilename: inspected.sanitizedFilename,
          mimeType: inspected.canonicalMimeType,
          sizeBytes: BigInt(inspected.sizeBytes),
          checksumSha256: inspected.checksumSha256,
          currentVersionNumber: nextVersion,
        },
      });

      await tx.clinicalDocument.update({
        where: { id: existing.id },
        data: { updatedByUserId: actor.userId },
      });

      return tx.clinicalDocument.findUniqueOrThrow({
        where: { id: existing.id },
        include: DOCUMENT_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCUMENT_VERSION_UPLOADED',
      entityName: 'documents',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        versionNumber: nextVersion,
        mimeType: inspected.canonicalMimeType,
        checksumSha256: inspected.checksumSha256,
      },
    });

    return this.serializeDocument(updated);
  }

  async listDocuments(query: QueryDocumentsDto, actor: AuthenticatedPrincipal) {
    const isDoctorOnly =
      !actor.roles.includes('ADMIN') &&
      !actor.roles.includes('RECEPCION') &&
      !actor.roles.includes('AUXILIAR') &&
      actor.roles.includes('MEDICO');

    if (isDoctorOnly && !actor.doctorId) {
      return [];
    }

    const where: Prisma.ClinicalDocumentWhereInput = {
      deletedAt: null,
      status: { not: DocumentStatus.REVOKED },
      ...(query.patientId ? { patientId: query.patientId } : {}),
      ...(query.documentType ? { documentType: query.documentType } : {}),
      ...(query.consultationId
        ? { relations: { some: { consultationId: query.consultationId } } }
        : {}),
      ...(query.ancillaryOrderId
        ? { relations: { some: { ancillaryOrderId: query.ancillaryOrderId } } }
        : {}),
      ...(query.ancillaryResultId
        ? { relations: { some: { ancillaryResultId: query.ancillaryResultId } } }
        : {}),
      ...(isDoctorOnly
        ? {
            OR: [
              { createdByUserId: actor.userId },
              { issuedByUserId: actor.userId },
              {
                patient: {
                  OR: [
                    { appointments: { some: { doctorId: actor.doctorId!, deletedAt: null } } },
                    { consultations: { some: { doctorId: actor.doctorId!, deletedAt: null } } },
                    { prescriptions: { some: { doctorId: actor.doctorId!, deletedAt: null } } },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.clinicalDocument.findMany({
      where,
      include: DOCUMENT_INCLUDE,
      orderBy: { issuedAt: 'desc' },
    });

    return rows
      .filter((r) => this.canPrincipalReadDocumentType(actor, r.documentType))
      .map((r) => this.serializeDocument(r));
  }

  async getDocumentById(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const row = await this.prisma.clinicalDocument.findFirst({
      where: { id, deletedAt: null },
      include: DOCUMENT_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Documento no encontrado');
    }
    await this.assertCanReadDocument(actor, row, request);
    return this.serializeDocument(row);
  }

  async verifyIntegrity(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const row = await this.prisma.clinicalDocument.findFirst({
      where: { id, deletedAt: null },
      include: { file: true },
    });
    if (!row) {
      throw new NotFoundException('Documento no encontrado');
    }
    await this.assertCanReadDocument(actor, row, request);

    const buffer = await this.storage.getDocumentBuffer({
      bucket: row.file.storageBucket,
      objectKey: row.file.currentObjectKey,
    });
    const actualSha256 = createHash('sha256').update(buffer).digest('hex');
    const intact =
      actualSha256 === row.file.checksumSha256 && buffer.length === Number(row.file.sizeBytes);

    if (!intact) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'DOCUMENT_INTEGRITY_FAILED',
        entityName: 'documents',
        entityId: row.id,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: { expectedSha256: row.file.checksumSha256, actualSha256 },
      });
      throw new ConflictException({
        error: 'FILE_INTEGRITY_MISMATCH',
        message:
          'La verificación SHA-256 del archivo almacenado en MinIO no coincide con PostgreSQL',
      });
    }

    return {
      documentId: row.id,
      documentCode: row.documentCode,
      intact: true,
      expectedSha256: row.file.checksumSha256,
      actualSha256,
      sizeBytes: buffer.length,
      currentVersionNumber: row.file.currentVersionNumber,
    };
  }

  async downloadDocument(
    id: string,
    versionNumber: number | undefined,
    actor: AuthenticatedPrincipal,
    request: Request,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string; checksumSha256: string }> {
    const row = await this.prisma.clinicalDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        file: {
          include: {
            versions: { orderBy: { versionNumber: 'asc' } },
          },
        },
      },
    });
    if (!row || row.status === DocumentStatus.REVOKED || row.file.deletedAt !== null) {
      throw new NotFoundException('Documento no encontrado o eliminado lógicamente');
    }

    await this.assertCanReadDocument(actor, row, request);

    const targetVersion =
      versionNumber !== undefined
        ? row.file.versions.find((v) => v.versionNumber === versionNumber)
        : row.file.versions.find((v) => v.versionNumber === row.file.currentVersionNumber);

    if (!targetVersion) {
      throw new NotFoundException(`Versión v${versionNumber} no encontrada para este documento`);
    }

    const buffer = await this.storage.getDocumentBuffer({
      bucket: targetVersion.storageBucket,
      objectKey: targetVersion.storageObjectKey,
    });

    const actualSha256 = createHash('sha256').update(buffer).digest('hex');
    if (actualSha256 !== targetVersion.checksumSha256) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'DOCUMENT_INTEGRITY_MISMATCH',
        entityName: 'documents',
        entityId: row.id,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: {
          versionNumber: targetVersion.versionNumber,
          expectedSha256: targetVersion.checksumSha256,
          actualSha256,
        },
      });
      throw new ConflictException({
        error: 'FILE_INTEGRITY_MISMATCH',
        message: 'Integridad comprometida: el hash SHA-256 del archivo no coincide con el registro',
      });
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCUMENT_DOWNLOADED',
      entityName: 'documents',
      entityId: row.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        documentCode: row.documentCode,
        versionNumber: targetVersion.versionNumber,
      },
    });

    return {
      buffer,
      mimeType: targetVersion.mimeType,
      filename: row.file.originalFilename,
      checksumSha256: targetVersion.checksumSha256,
    };
  }

  async linkRelation(
    documentId: string,
    dto: LinkDocumentRelationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.clinicalDocument.findFirst({
      where: { id: documentId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Documento no encontrado');
    }

    const relationData = this.buildRelationCreateInput(
      documentId,
      dto.targetType,
      dto.targetId,
      dto.relationRole?.trim() || 'ATTACHMENT',
      actor.userId,
    );

    const alreadyLinked = await this.prisma.documentRelation.findFirst({
      where: {
        documentId,
        targetType: dto.targetType,
        ...(relationData.patientId ? { patientId: relationData.patientId } : {}),
        ...(relationData.appointmentId ? { appointmentId: relationData.appointmentId } : {}),
        ...(relationData.consultationId ? { consultationId: relationData.consultationId } : {}),
        ...(relationData.prescriptionId ? { prescriptionId: relationData.prescriptionId } : {}),
        ...(relationData.ancillaryOrderId
          ? { ancillaryOrderId: relationData.ancillaryOrderId }
          : {}),
        ...(relationData.ancillaryResultId
          ? { ancillaryResultId: relationData.ancillaryResultId }
          : {}),
        ...(relationData.paymentId ? { paymentId: relationData.paymentId } : {}),
      },
      select: { id: true },
    });

    if (!alreadyLinked) {
      await this.prisma.documentRelation.create({ data: relationData });
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCUMENT_RELATION_LINKED',
      entityName: 'documents',
      entityId: documentId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { targetType: dto.targetType, targetId: dto.targetId },
    });

    return this.getDocumentById(documentId, actor, request);
  }

  async logicalDeleteDocument(
    id: string,
    dto: DeleteDocumentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.clinicalDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        prescriptionDocuments: { select: { id: true } },
        relations: {
          where: { ancillaryResultId: { not: null } },
          include: {
            ancillaryResult: { select: { id: true, status: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Documento no encontrado');
    }

    const linkedValidatedResult = existing.relations.some(
      (r) => r.ancillaryResult?.status === AncillaryResultStatus.FINAL_VALIDATED,
    );
    if (existing.prescriptionDocuments.length > 0 || linkedValidatedResult) {
      throw new ConflictException({
        error: 'DOCUMENT_PROTECTED_BY_FINALIZED_RECORD',
        message:
          'No se puede eliminar un documento que respalda una receta emitida o un resultado auxiliar ya autorizado',
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.clinicalDocument.update({
        where: { id: existing.id },
        data: {
          status: DocumentStatus.REVOKED,
          deletedAt: now,
          updatedByUserId: actor.userId,
        },
      });
      await tx.fileObject.update({
        where: { id: existing.fileId },
        data: { deletedAt: now },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCUMENT_LOGICALLY_DELETED',
      entityName: 'documents',
      entityId: existing.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { reason: dto.reason.trim(), documentCode: existing.documentCode },
    });

    return {
      id: existing.id,
      documentCode: existing.documentCode,
      status: DocumentStatus.REVOKED,
      deletedAt: now.toISOString(),
    };
  }
}
