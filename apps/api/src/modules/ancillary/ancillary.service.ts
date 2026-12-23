import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AncillaryOrderStatus,
  AncillaryResultStatus,
  AuditOutcome,
  ClinicalDocumentType,
  DocumentRelationTargetType,
  DocumentStatus,
  OrderPriority,
  Prisma,
} from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { getLimaDayBounds, toLimaParts } from '../appointments/lima-date.util';
import { AuditService } from '../audit/audit.service';
import { DocumentsService, type UploadedBinaryFile } from '../documents/documents.service';
import {
  ancillaryTypeToCategory,
  ancillaryTypeToLabel,
  dbStatusesForTrayFilter,
  parseAncillaryStudyType,
  parseOrderStatusInput,
  toTrayStatus,
} from './ancillary-type.util';
import type {
  AuthorizeAncillaryResultDto,
  ChangeAncillaryOrderStatusDto,
  CreateAncillaryOrderDto,
  CreateAncillaryResultDto,
  QueryAncillaryOrdersDto,
  UpdateAncillaryResultDto,
} from './dto/ancillary.dto';

const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  secondLastName: true,
} satisfies Prisma.UserSelect;

const DOCUMENT_SUMMARY_INCLUDE = {
  document: {
    include: {
      file: {
        include: {
          uploadedByUser: { select: USER_SUMMARY_SELECT },
        },
      },
    },
  },
} satisfies Prisma.DocumentRelationInclude;

const ORDER_DETAIL_INCLUDE = {
  patient: {
    select: {
      id: true,
      medicalRecordNumber: true,
      firstName: true,
      lastName: true,
      secondLastName: true,
      identifiers: {
        where: { deletedAt: null, isPrimary: true },
        take: 1,
        select: { identifierType: true, identifierNumber: true },
      },
    },
  },
  consultation: {
    select: {
      id: true,
      consultationCode: true,
      startedAt: true,
      specialty: { select: { id: true, name: true } },
    },
  },
  orderedByDoctor: {
    select: {
      id: true,
      shortCode: true,
      cmpNumber: true,
      user: { select: USER_SUMMARY_SELECT },
    },
  },
  cie10: { select: { id: true, code: true, description: true } },
  createdByUser: { select: USER_SUMMARY_SELECT },
  studyLines: {
    orderBy: { sortOrder: 'asc' as const },
  },
  statusHistory: {
    orderBy: { changedAt: 'asc' as const },
    include: { changedByUser: { select: USER_SUMMARY_SELECT } },
  },
  documentRelations: {
    where: {
      document: { deletedAt: null, status: { not: DocumentStatus.REVOKED } },
    },
    orderBy: { createdAt: 'asc' as const },
    include: DOCUMENT_SUMMARY_INCLUDE,
  },
  results: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    include: {
      performedByUser: { select: USER_SUMMARY_SELECT },
      authorizedByUser: { select: USER_SUMMARY_SELECT },
      validatedByDoctor: {
        select: {
          id: true,
          cmpNumber: true,
          rneNumber: true,
          user: { select: USER_SUMMARY_SELECT },
        },
      },
      documentRelations: {
        where: {
          document: { deletedAt: null, status: { not: DocumentStatus.REVOKED } },
        },
        orderBy: { createdAt: 'asc' as const },
        include: DOCUMENT_SUMMARY_INCLUDE,
      },
    },
  },
} satisfies Prisma.AncillaryOrderInclude;

type OrderDetailRow = Prisma.AncillaryOrderGetPayload<{ include: typeof ORDER_DETAIL_INCLUDE }>;

function formatPerson(
  u: {
    firstName: string;
    lastName: string;
    secondLastName?: string | null;
  } | null,
): string {
  if (!u) return '';
  return [u.firstName, u.lastName, u.secondLastName].filter(Boolean).join(' ');
}

function serializeUser(
  u: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
  } | null,
) {
  if (!u) return null;
  return { id: u.id, username: u.username, fullName: formatPerson(u) };
}

function serializeLinkedDocument(rel: OrderDetailRow['documentRelations'][number]) {
  const doc = rel.document;
  return {
    id: doc.id,
    documentCode: doc.documentCode,
    title: doc.title,
    documentType: doc.documentType,
    originalFilename: doc.file.originalFilename,
    mimeType: doc.file.mimeType,
    sizeBytes: Number(doc.file.sizeBytes),
    checksumSha256: doc.file.checksumSha256,
    currentVersionNumber: doc.file.currentVersionNumber,
    uploadedBy: serializeUser(doc.file.uploadedByUser),
    issuedAt: doc.issuedAt.toISOString(),
    downloadPath: `/api/v1/documents/${doc.id}/download`,
  };
}

function generateCode(prefix: 'ORD' | 'RES', date: Date): string {
  const compact = toLimaParts(date).dateStr.replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${compact}-${suffix}`;
}

@Injectable()
export class AncillaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documentsService: DocumentsService,
    private readonly auditService: AuditService,
  ) {}

  private serializeOrder(row: OrderDetailRow) {
    const primaryId = row.patient.identifiers[0] ?? null;
    const trayStatus = toTrayStatus(row.status);

    // Deduplicar documentos asociados a la orden
    const orderDocsMap = new Map<string, ReturnType<typeof serializeLinkedDocument>>();
    for (const rel of row.documentRelations) {
      orderDocsMap.set(rel.document.id, serializeLinkedDocument(rel));
    }

    return {
      id: row.id,
      orderNumber: row.orderNumber,
      ancillaryType: row.ancillaryType,
      ancillaryTypeLabel: ancillaryTypeToLabel(row.ancillaryType),
      category: row.category,
      requestedStudyName: row.requestedStudyName ?? ancillaryTypeToLabel(row.ancillaryType),
      priority: row.priority,
      status: row.status,
      trayStatus,
      clinicalIndication: row.clinicalIndication,
      observations: row.observations,
      requestDetails: row.requestDetails,
      studyLines: row.studyLines.map((l) => ({
        id: l.id,
        studyId: l.studyId,
        code: l.codeSnapshot,
        name: l.nameSnapshot,
        section: l.sectionSnapshot,
        specimen: l.specimenSnapshot,
        notes: l.notes,
        sortOrder: l.sortOrder,
      })),
      cancelledReason: row.cancelledReason,
      orderedAt: row.orderedAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
      patient: {
        id: row.patient.id,
        medicalRecordNumber: row.patient.medicalRecordNumber,
        fullName: formatPerson(row.patient),
        primaryIdentifier: primaryId,
      },
      consultation: row.consultation
        ? {
            id: row.consultation.id,
            consultationCode: row.consultation.consultationCode,
            specialtyName: row.consultation.specialty.name,
            startedAt: row.consultation.startedAt.toISOString(),
          }
        : null,
      orderedByDoctor: row.orderedByDoctor
        ? {
            id: row.orderedByDoctor.id,
            shortCode: row.orderedByDoctor.shortCode,
            cmpNumber: row.orderedByDoctor.cmpNumber,
            fullName: formatPerson(row.orderedByDoctor.user),
          }
        : null,
      cie10: row.cie10,
      createdBy: serializeUser(row.createdByUser),
      statusHistory: row.statusHistory.map((h) => ({
        id: h.id,
        previousStatus: h.previousStatus,
        previousTrayStatus: h.previousStatus ? toTrayStatus(h.previousStatus) : null,
        newStatus: h.newStatus,
        newTrayStatus: toTrayStatus(h.newStatus),
        notes: h.notes,
        changedBy: serializeUser(h.changedByUser),
        changedAt: h.changedAt.toISOString(),
      })),
      attachments: Array.from(orderDocsMap.values()),
      results: row.results.map((r) => ({
        id: r.id,
        resultCode: r.resultCode,
        ancillaryOrderId: r.ancillaryOrderId,
        patientId: r.patientId,
        consultationId: r.consultationId,
        status: r.status,
        isAuthorized: r.status === AncillaryResultStatus.FINAL_VALIDATED,
        reportTitle: r.reportTitle,
        reportContent: r.reportContent,
        summaryText: r.summaryText,
        observations: r.observations,
        structuredValues: r.structuredValues,
        isCriticalAbnormal: r.isCriticalAbnormal,
        performedAt: r.performedAt?.toISOString() ?? null,
        validatedAt: r.validatedAt?.toISOString() ?? null,
        authorizedAt: r.authorizedAt?.toISOString() ?? null,
        performedBy: serializeUser(r.performedByUser),
        authorizedBy: serializeUser(r.authorizedByUser),
        validatedByDoctor: r.validatedByDoctor
          ? {
              id: r.validatedByDoctor.id,
              cmpNumber: r.validatedByDoctor.cmpNumber,
              rneNumber: r.validatedByDoctor.rneNumber,
              fullName: formatPerson(r.validatedByDoctor.user),
            }
          : null,
        attachments: r.documentRelations.map((rel) => serializeLinkedDocument(rel)),
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  // ==================== ORDERS TRAY ====================

  private isDoctorOnlyScope(actor?: AuthenticatedPrincipal): boolean {
    if (!actor) return false;
    return (
      !actor.roles.includes('ADMIN') &&
      !actor.roles.includes('AUXILIAR') &&
      actor.roles.includes('MEDICO')
    );
  }

  async listOrders(query: QueryAncillaryOrdersDto, actor?: AuthenticatedPrincipal) {
    const doctorOnly = this.isDoctorOnlyScope(actor);
    if (doctorOnly && !actor?.doctorId) {
      return {
        items: [],
        summary: {
          total: 0,
          pendingCount: 0,
          inProcessCount: 0,
          completedCount: 0,
          cancelledCount: 0,
          byType: { LABORATORIO: 0, ECOGRAFIA: 0, RADIOGRAFIA: 0, OTROS: 0 },
        },
      };
    }
    const effectiveDoctorId = doctorOnly ? actor!.doctorId! : query.orderedByDoctorId;

    const where: Prisma.AncillaryOrderWhereInput = {
      deletedAt: null,
      ...(query.trayStatus ? { status: { in: dbStatusesForTrayFilter(query.trayStatus) } } : {}),
      ...(query.ancillaryType
        ? query.ancillaryType.trim().toUpperCase() === 'IMAGENES'
          ? {
              ancillaryType: {
                in: [
                  'ECOGRAFIA',
                  'RADIOGRAFIA',
                  'TOMOGRAFIA',
                  'RESONANCIA',
                  'CARDIOLOGIA',
                  'ENDOSCOPIA',
                  'PROCEDIMIENTOS',
                  'OTROS',
                ],
              },
            }
          : query.ancillaryType.trim().toUpperCase() === 'LABORATORIO_ALL'
            ? { ancillaryType: { in: ['LABORATORIO', 'ANATOMIA_PATOLOGICA'] } }
            : { ancillaryType: parseAncillaryStudyType(query.ancillaryType) }
        : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
      ...(query.consultationId ? { consultationId: query.consultationId } : {}),
      ...(effectiveDoctorId ? { orderedByDoctorId: effectiveDoctorId } : {}),
    };

    if (query.dateFrom || query.dateTo) {
      where.orderedAt = {
        ...(query.dateFrom ? { gte: getLimaDayBounds(query.dateFrom).start } : {}),
        ...(query.dateTo ? { lte: getLimaDayBounds(query.dateTo).end } : {}),
      };
    }

    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { requestedStudyName: { contains: q, mode: 'insensitive' } },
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
      ];
    }

    const rows = await this.prisma.ancillaryOrder.findMany({
      where,
      include: ORDER_DETAIL_INCLUDE,
      orderBy: [{ orderedAt: 'desc' }],
    });

    const items = rows.map((r) => this.serializeOrder(r));

    const summary = {
      total: items.length,
      pendingCount: items.filter((i) => i.trayStatus === 'PENDIENTE').length,
      inProcessCount: items.filter((i) => i.trayStatus === 'EN_PROCESO').length,
      completedCount: items.filter((i) => i.trayStatus === 'COMPLETADA').length,
      cancelledCount: items.filter((i) => i.trayStatus === 'CANCELADA').length,
      byType: {
        LABORATORIO: items.filter((i) => i.ancillaryType === 'LABORATORIO').length,
        ECOGRAFIA: items.filter((i) => i.ancillaryType === 'ECOGRAFIA').length,
        RADIOGRAFIA: items.filter((i) => i.ancillaryType === 'RADIOGRAFIA').length,
        OTROS: items.filter((i) => i.ancillaryType === 'OTROS').length,
      },
    };

    return { items, summary };
  }

  async getOrderById(id: string, actor?: AuthenticatedPrincipal) {
    const row = await this.prisma.ancillaryOrder.findFirst({
      where: { id, deletedAt: null },
      include: ORDER_DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Orden auxiliar no encontrada');
    }
    if (this.isDoctorOnlyScope(actor) && row.orderedByDoctorId !== actor?.doctorId) {
      throw new ForbiddenException(
        'Solo el médico solicitante, personal auxiliar o un administrador puede consultar esta orden',
      );
    }
    return this.serializeOrder(row);
  }

  async createOrder(dto: CreateAncillaryOrderDto, actor: AuthenticatedPrincipal, request: Request) {
    const ancillaryType = parseAncillaryStudyType(dto.ancillaryType);
    const category = ancillaryTypeToCategory(ancillaryType);

    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, deletedAt: null },
      select: { id: true },
    });
    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    let resolvedDoctorId = dto.orderedByDoctorId ?? actor.doctorId ?? null;
    if (dto.consultationId) {
      const consultation = await this.prisma.consultation.findFirst({
        where: { id: dto.consultationId, deletedAt: null },
        select: { id: true, patientId: true, doctorId: true },
      });
      if (!consultation) {
        throw new NotFoundException('Atención / consulta médica no encontrada');
      }
      if (consultation.patientId !== dto.patientId) {
        throw new BadRequestException(
          'La consulta seleccionada no corresponde al paciente indicado',
        );
      }
      resolvedDoctorId = resolvedDoctorId ?? consultation.doctorId;
    }

    if (dto.cie10Id) {
      const cie = await this.prisma.cie10Catalog.findUnique({
        where: { id: dto.cie10Id },
        select: { id: true },
      });
      if (!cie) throw new NotFoundException('Código CIE-10 no encontrado');
    }

    const uniqueStudyIds = Array.from(new Set(dto.studyIds ?? []));
    const customList = (dto.customStudies ?? []).map((s) => s.trim()).filter((s) => s.length >= 2);
    const catalogStudies =
      uniqueStudyIds.length > 0
        ? await this.prisma.ancillaryStudy.findMany({
            where: { id: { in: uniqueStudyIds }, deletedAt: null },
            orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
          })
        : [];

    const combinedNames = [...catalogStudies.map((s) => s.name), ...customList];
    const explicitName = dto.requestedStudyName?.trim() ?? '';
    if (!explicitName && combinedNames.length === 0) {
      throw new BadRequestException(
        'Debe seleccionar al menos un examen o ingresar el nombre del estudio solicitado',
      );
    }

    const summaryName =
      explicitName ||
      (combinedNames.length <= 3
        ? combinedNames.join(' + ')
        : `${combinedNames.slice(0, 3).join(' + ')} (+${combinedNames.length - 3} más)`
      ).slice(0, 250);

    const now = new Date();
    const orderNumber = generateCode('ORD', now);

    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.ancillaryOrder.create({
        data: {
          orderNumber,
          patientId: dto.patientId,
          consultationId: dto.consultationId ?? null,
          orderedByDoctorId: resolvedDoctorId,
          category,
          ancillaryType,
          requestedStudyName: summaryName,
          priority: dto.priority ?? OrderPriority.ROUTINE,
          status: AncillaryOrderStatus.ORDERED,
          clinicalIndication: dto.clinicalIndication?.trim() || null,
          observations: dto.observations?.trim() || null,
          requestDetails: dto.requestDetails
            ? (dto.requestDetails as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          cie10Id: dto.cie10Id ?? null,
          orderedAt: now,
          createdByUserId: actor.userId,
        },
      });

      if (catalogStudies.length > 0 || customList.length > 0) {
        const lines = [
          ...catalogStudies.map((st, idx) => ({
            ancillaryOrderId: order.id,
            studyId: st.id,
            codeSnapshot: st.code,
            nameSnapshot: st.name.slice(0, 200),
            sectionSnapshot: st.sectionLabel.slice(0, 120),
            specimenSnapshot: st.specimen ? st.specimen.slice(0, 120) : null,
            sortOrder: idx + 1,
          })),
          ...customList.map((name, idx) => ({
            ancillaryOrderId: order.id,
            studyId: null,
            codeSnapshot: null,
            nameSnapshot: name.slice(0, 200),
            sectionSnapshot: 'Otros / Adicionales',
            specimenSnapshot: null,
            sortOrder: catalogStudies.length + idx + 1,
          })),
        ];
        await tx.ancillaryOrderStudyLine.createMany({ data: lines });
      }

      await tx.ancillaryOrderStatusHistory.create({
        data: {
          ancillaryOrderId: order.id,
          previousStatus: null,
          newStatus: AncillaryOrderStatus.ORDERED,
          notes: `Orden ${ancillaryTypeToLabel(ancillaryType)} registrada: ${summaryName}`.slice(0, 255),
          changedByUserId: actor.userId,
        },
      });

      return tx.ancillaryOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: ORDER_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ANCILLARY_ORDER_CREATED',
      entityName: 'ancillary_orders',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        orderNumber: created.orderNumber,
        ancillaryType: created.ancillaryType,
        patientId: created.patientId,
        consultationId: created.consultationId,
      },
    });

    return this.serializeOrder(created);
  }

  async changeOrderStatus(
    id: string,
    dto: ChangeAncillaryOrderStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const nextStatus = parseOrderStatusInput(dto.status);
    const notes = dto.notes?.trim() || null;

    if (nextStatus === AncillaryOrderStatus.CANCELLED && (!notes || notes.length < 3)) {
      throw new BadRequestException('Para cancelar una orden debe indicar un motivo');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.ancillaryOrder.findFirst({
        where: { id, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException('Orden auxiliar no encontrada');
      }
      if (existing.status === AncillaryOrderStatus.CANCELLED) {
        throw new ConflictException('Una orden cancelada no puede cambiar de estado');
      }
      if (existing.status === nextStatus) {
        return tx.ancillaryOrder.findUniqueOrThrow({
          where: { id },
          include: ORDER_DETAIL_INCLUDE,
        });
      }

      const now = new Date();
      await tx.ancillaryOrder.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(nextStatus === AncillaryOrderStatus.REPORTED ? { completedAt: now } : {}),
          ...(nextStatus === AncillaryOrderStatus.CANCELLED ? { cancelledReason: notes } : {}),
          updatedByUserId: actor.userId,
        },
      });

      await tx.ancillaryOrderStatusHistory.create({
        data: {
          ancillaryOrderId: id,
          previousStatus: existing.status,
          newStatus: nextStatus,
          notes: notes ?? `Cambio de estado a ${toTrayStatus(nextStatus)}`,
          changedByUserId: actor.userId,
        },
      });

      return tx.ancillaryOrder.findUniqueOrThrow({
        where: { id },
        include: ORDER_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ANCILLARY_ORDER_STATUS_CHANGED',
      entityName: 'ancillary_orders',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { status: updated.status, trayStatus: toTrayStatus(updated.status), notes },
    });

    return this.serializeOrder(updated);
  }

  // ==================== MULTIPLE ATTACHMENTS ON ORDER ====================

  async uploadOrderAttachments(
    orderId: string,
    files: UploadedBinaryFile[],
    titlePrefix: string | undefined,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Debe adjuntar al menos un archivo (PDF, JPG, JPEG o PNG)');
    }

    const order = await this.prisma.ancillaryOrder.findFirst({
      where: { id: orderId, deletedAt: null },
      select: { id: true, orderNumber: true, patientId: true, consultationId: true, status: true },
    });
    if (!order) {
      throw new NotFoundException('Orden auxiliar no encontrada');
    }
    if (order.status === AncillaryOrderStatus.CANCELLED) {
      throw new ConflictException('No se pueden adjuntar archivos a una orden cancelada');
    }

    const uploadedDocs = [];
    for (const file of files) {
      const title = titlePrefix?.trim()
        ? `${titlePrefix.trim()} - ${file.originalname}`
        : `Adjunto ${order.orderNumber} - ${file.originalname}`;

      const doc = await this.documentsService.uploadDocument(
        file,
        {
          title: title.slice(0, 200),
          documentType: ClinicalDocumentType.ANCILLARY_RESULT_REPORT,
          patientId: order.patientId,
          ancillaryOrderId: order.id,
          ...(order.consultationId ? { consultationId: order.consultationId } : {}),
          isConfidential: true,
        },
        actor,
        request,
      );
      uploadedDocs.push(doc);
    }

    return {
      orderId: order.id,
      uploadedCount: uploadedDocs.length,
      documents: uploadedDocs,
    };
  }

  // ==================== RESULTS, REPORTS, OBSERVATIONS & AUTHORIZATION ====================

  async createResult(
    orderId: string,
    dto: CreateAncillaryResultDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const order = await this.prisma.ancillaryOrder.findFirst({
      where: { id: orderId, deletedAt: null },
    });
    if (!order) {
      throw new NotFoundException('Orden auxiliar no encontrada');
    }
    if (order.status === AncillaryOrderStatus.CANCELLED) {
      throw new ConflictException('No se pueden registrar resultados en una orden cancelada');
    }

    const resolvedConsultationId = dto.consultationId ?? order.consultationId ?? null;
    if (resolvedConsultationId) {
      const cons = await this.prisma.consultation.findFirst({
        where: { id: resolvedConsultationId, deletedAt: null },
        select: { id: true, patientId: true },
      });
      if (!cons || cons.patientId !== order.patientId) {
        throw new BadRequestException(
          'La atención vinculada no existe o pertenece a otro paciente',
        );
      }
    }

    const canAuthorizeNow =
      Boolean(dto.authorizeNow) &&
      (actor.roles.includes('ADMIN') || actor.permissions.includes('ancillary_results.validate'));

    const now = new Date();
    const resultCode = generateCode('RES', now);

    const createdResultId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.ancillaryResult.create({
        data: {
          resultCode,
          ancillaryOrderId: order.id,
          patientId: order.patientId,
          consultationId: resolvedConsultationId,
          status: canAuthorizeNow
            ? AncillaryResultStatus.FINAL_VALIDATED
            : AncillaryResultStatus.PRELIMINARY,
          reportTitle: dto.reportTitle.trim(),
          reportContent: dto.reportContent.trim(),
          summaryText: dto.summaryText?.trim() || null,
          observations: dto.observations?.trim() || null,
          structuredValues: dto.structuredValues
            ? (dto.structuredValues as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          isCriticalAbnormal: dto.isCriticalAbnormal ?? false,
          performedAt: dto.performedAt ? new Date(dto.performedAt) : now,
          performedByUserId: actor.userId,
          ...(canAuthorizeNow
            ? {
                authorizedByUserId: actor.userId,
                authorizedAt: now,
                validatedAt: now,
                validatedByDoctorId: actor.doctorId ?? null,
              }
            : {}),
          createdByUserId: actor.userId,
        },
      });

      // Avanzar estado de la orden automáticamente
      const nextOrderStatus = canAuthorizeNow
        ? AncillaryOrderStatus.REPORTED
        : order.status === AncillaryOrderStatus.ORDERED ||
            order.status === AncillaryOrderStatus.PAID_READY
          ? AncillaryOrderStatus.IN_PROCESS
          : order.status;

      if (nextOrderStatus !== order.status) {
        await tx.ancillaryOrder.update({
          where: { id: order.id },
          data: {
            status: nextOrderStatus,
            ...(nextOrderStatus === AncillaryOrderStatus.REPORTED ? { completedAt: now } : {}),
            updatedByUserId: actor.userId,
          },
        });
        await tx.ancillaryOrderStatusHistory.create({
          data: {
            ancillaryOrderId: order.id,
            previousStatus: order.status,
            newStatus: nextOrderStatus,
            notes: canAuthorizeNow
              ? `Resultado ${resultCode} autorizado y orden completada`
              : `Resultado preliminar ${resultCode} registrado`,
            changedByUserId: actor.userId,
          },
        });
      }

      return created.id;
    });

    // Vincular documentos ya cargados al resultado (y orden)
    for (const docId of dto.documentIds ?? []) {
      await this.documentsService.linkRelation(
        docId,
        {
          targetType: DocumentRelationTargetType.ANCILLARY_RESULT,
          targetId: createdResultId,
          relationRole: 'PRIMARY',
        },
        actor,
        request,
      );
      await this.documentsService.linkRelation(
        docId,
        {
          targetType: DocumentRelationTargetType.ANCILLARY_ORDER,
          targetId: order.id,
          relationRole: 'RESULT_ATTACHMENT',
        },
        actor,
        request,
      );
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ANCILLARY_RESULT_CREATED',
      entityName: 'ancillary_results',
      entityId: createdResultId,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        resultCode,
        ancillaryOrderId: order.id,
        consultationId: resolvedConsultationId,
        authorizedImmediately: canAuthorizeNow,
      },
    });

    return this.getOrderById(order.id);
  }

  async updateResult(
    resultId: string,
    dto: UpdateAncillaryResultDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.ancillaryResult.findFirst({
      where: { id: resultId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Resultado auxiliar no encontrado');
    }
    if (existing.status === AncillaryResultStatus.FINAL_VALIDATED) {
      throw new ConflictException({
        error: 'RESULT_ALREADY_AUTHORIZED',
        message: 'Un resultado auxiliar ya autorizado y validado no puede modificarse directamente',
      });
    }

    await this.prisma.ancillaryResult.update({
      where: { id: resultId },
      data: {
        ...(dto.reportTitle !== undefined ? { reportTitle: dto.reportTitle.trim() } : {}),
        ...(dto.reportContent !== undefined ? { reportContent: dto.reportContent.trim() } : {}),
        ...(dto.summaryText !== undefined ? { summaryText: dto.summaryText.trim() || null } : {}),
        ...(dto.observations !== undefined
          ? { observations: dto.observations.trim() || null }
          : {}),
        ...(dto.structuredValues !== undefined
          ? { structuredValues: dto.structuredValues as Prisma.InputJsonValue }
          : {}),
        ...(dto.isCriticalAbnormal !== undefined
          ? { isCriticalAbnormal: dto.isCriticalAbnormal }
          : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ANCILLARY_RESULT_UPDATED',
      entityName: 'ancillary_results',
      entityId: resultId,
      outcome: AuditOutcome.SUCCESS,
      request,
    });

    return this.getOrderById(existing.ancillaryOrderId);
  }

  async uploadResultAttachments(
    resultId: string,
    files: UploadedBinaryFile[],
    titlePrefix: string | undefined,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Debe adjuntar al menos un archivo (PDF, JPG, JPEG o PNG)');
    }

    const result = await this.prisma.ancillaryResult.findFirst({
      where: { id: resultId, deletedAt: null },
      select: {
        id: true,
        resultCode: true,
        status: true,
        patientId: true,
        ancillaryOrderId: true,
        consultationId: true,
      },
    });
    if (!result) {
      throw new NotFoundException('Resultado auxiliar no encontrado');
    }
    if (
      result.status === AncillaryResultStatus.FINAL_VALIDATED ||
      result.status === AncillaryResultStatus.CANCELLED
    ) {
      throw new ConflictException(
        'No se pueden adjuntar archivos a un resultado ya autorizado o cancelado',
      );
    }

    const uploadedDocs = [];
    for (const file of files) {
      const title = titlePrefix?.trim()
        ? `${titlePrefix.trim()} - ${file.originalname}`
        : `Resultado ${result.resultCode} - ${file.originalname}`;

      const doc = await this.documentsService.uploadDocument(
        file,
        {
          title: title.slice(0, 200),
          documentType: ClinicalDocumentType.ANCILLARY_RESULT_REPORT,
          patientId: result.patientId,
          ancillaryOrderId: result.ancillaryOrderId,
          ancillaryResultId: result.id,
          ...(result.consultationId ? { consultationId: result.consultationId } : {}),
          isConfidential: true,
        },
        actor,
        request,
      );
      uploadedDocs.push(doc);
    }

    return {
      resultId: result.id,
      ancillaryOrderId: result.ancillaryOrderId,
      uploadedCount: uploadedDocs.length,
      documents: uploadedDocs,
    };
  }

  async authorizeResult(
    resultId: string,
    dto: AuthorizeAncillaryResultDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const now = new Date();

    const orderId = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.ancillaryResult.findFirst({
        where: { id: resultId, deletedAt: null },
        include: { ancillaryOrder: true },
      });
      if (!existing) {
        throw new NotFoundException('Resultado auxiliar no encontrado');
      }
      if (existing.status === AncillaryResultStatus.CANCELLED) {
        throw new ConflictException('No se puede autorizar un resultado cancelado');
      }

      await tx.ancillaryResult.update({
        where: { id: resultId },
        data: {
          status: AncillaryResultStatus.FINAL_VALIDATED,
          authorizedByUserId: actor.userId,
          authorizedAt: now,
          validatedAt: now,
          validatedByDoctorId: actor.doctorId ?? existing.validatedByDoctorId,
          ...(dto.observations?.trim() ? { observations: dto.observations.trim() } : {}),
          updatedByUserId: actor.userId,
        },
      });

      if (
        dto.markOrderCompleted !== false &&
        existing.ancillaryOrder.status !== AncillaryOrderStatus.REPORTED
      ) {
        await tx.ancillaryOrder.update({
          where: { id: existing.ancillaryOrderId },
          data: {
            status: AncillaryOrderStatus.REPORTED,
            completedAt: now,
            updatedByUserId: actor.userId,
          },
        });
        await tx.ancillaryOrderStatusHistory.create({
          data: {
            ancillaryOrderId: existing.ancillaryOrderId,
            previousStatus: existing.ancillaryOrder.status,
            newStatus: AncillaryOrderStatus.REPORTED,
            notes: `Resultado ${existing.resultCode} autorizado y liberado a historia clínica`,
            changedByUserId: actor.userId,
          },
        });
      }

      return existing.ancillaryOrderId;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ANCILLARY_RESULT_AUTHORIZED',
      entityName: 'ancillary_results',
      entityId: resultId,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { status: AncillaryResultStatus.FINAL_VALIDATED, orderId },
    });

    return this.getOrderById(orderId);
  }

  async getPatientAuthorizedResults(patientId: string, consultationId?: string) {
    const rows = await this.prisma.ancillaryResult.findMany({
      where: {
        patientId,
        deletedAt: null,
        status: AncillaryResultStatus.FINAL_VALIDATED,
        ...(consultationId ? { consultationId } : {}),
      },
      orderBy: [{ authorizedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        ancillaryOrder: {
          select: {
            id: true,
            orderNumber: true,
            ancillaryType: true,
            requestedStudyName: true,
            orderedAt: true,
          },
        },
        consultation: { select: { id: true, consultationCode: true } },
        performedByUser: { select: USER_SUMMARY_SELECT },
        authorizedByUser: { select: USER_SUMMARY_SELECT },
        validatedByDoctor: {
          select: {
            id: true,
            cmpNumber: true,
            rneNumber: true,
            user: { select: USER_SUMMARY_SELECT },
          },
        },
        documentRelations: {
          where: {
            document: { deletedAt: null, status: { not: DocumentStatus.REVOKED } },
          },
          orderBy: { createdAt: 'asc' },
          include: DOCUMENT_SUMMARY_INCLUDE,
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      resultCode: r.resultCode,
      status: r.status,
      ancillaryOrder: {
        id: r.ancillaryOrder.id,
        orderNumber: r.ancillaryOrder.orderNumber,
        ancillaryType: r.ancillaryOrder.ancillaryType,
        ancillaryTypeLabel: ancillaryTypeToLabel(r.ancillaryOrder.ancillaryType),
        requestedStudyName: r.ancillaryOrder.requestedStudyName,
        orderedAt: r.ancillaryOrder.orderedAt.toISOString(),
      },
      consultation: r.consultation,
      reportTitle: r.reportTitle,
      reportContent: r.reportContent,
      summaryText: r.summaryText,
      observations: r.observations,
      structuredValues: r.structuredValues,
      isCriticalAbnormal: r.isCriticalAbnormal,
      performedAt: r.performedAt?.toISOString() ?? null,
      authorizedAt: (r.authorizedAt ?? r.validatedAt ?? r.createdAt).toISOString(),
      performedBy: serializeUser(r.performedByUser),
      authorizedBy: serializeUser(r.authorizedByUser),
      validatedByDoctor: r.validatedByDoctor
        ? {
            id: r.validatedByDoctor.id,
            cmpNumber: r.validatedByDoctor.cmpNumber,
            rneNumber: r.validatedByDoctor.rneNumber,
            fullName: formatPerson(r.validatedByDoctor.user),
          }
        : null,
      attachments: r.documentRelations.map((rel) => serializeLinkedDocument(rel)),
    }));
  }
}
