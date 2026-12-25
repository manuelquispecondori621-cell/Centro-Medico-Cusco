import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  BillingMode,
  CashClosureStatus,
  CashMovementType,
  CashRegisterStatus,
  ExternalCpeStatus,
  PaymentStatus,
  Prisma,
  ReceiptDocumentType,
  SettlementStatus,
  TaxAffectationType,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ElectronicBillingService } from '../electronic-billing/electronic-billing.service';
import {
  ApplyObligationDiscountDto,
  CancelObligationDto,
  CloseCashClosureDto,
  CreateAppointmentObligationDto,
  CreateCashMovementDto,
  CreateDirectSaleObligationDto,
  CreateDoctorSettlementDto,
  CreateTariffServiceDto,
  OpenCashClosureDto,
  PayObligationDto,
  QueryCashClosuresDto,
  QueryDoctorSettlementsDto,
  QueryObligationsDto,
  QueryPaymentsDto,
  QueryTariffDto,
  RefundPaymentDto,
  UpdateDoctorSettlementStatusDto,
  UpdateTariffServiceDto,
  VoidPaymentDto,
} from './dto/cash.dto';
import {
  centsToDecimal,
  centsToMoneyString,
  computeFeeCentsFromBps,
  computeProportionalCents,
  hashLockKey,
  normalizePaymentMethodCode,
  parseMoneyToCents,
  parsePercentageToBps,
  parsePositiveMoneyToCents,
} from './money.util';

const LOCK_NS_CASH_REGISTER = 41001;
const LOCK_NS_CASH_CLOSURE = 41002;
const LOCK_NS_OBLIGATION = 41003;

function buildCode(prefix: string): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${suffix}`;
}

function limaDayRange(dateFrom?: string, dateTo?: string): { gte?: Date; lte?: Date } | undefined {
  if (!dateFrom && !dateTo) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (dateFrom) {
    const day = dateFrom.slice(0, 10);
    range.gte = new Date(`${day}T00:00:00.000-05:00`);
  }
  if (dateTo) {
    const day = dateTo.slice(0, 10);
    range.lte = new Date(`${day}T23:59:59.999-05:00`);
  }
  return range;
}

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly electronicBillingService?: ElectronicBillingService,
  ) {}

  // ============================================================================
  // VÍNCULO ATENCIÓN <-> CAJA (BÚSQUEDA RÁPIDA POR N° ATENCIÓN / TICKET / HC / DNI)
  // ============================================================================

  async lookupAttentionForCash(rawCode: string) {
    const code = rawCode.trim();
    if (!code) {
      throw new BadRequestException('Ingrese un número de atención, ticket, HC o DNI.');
    }

    const appointmentInclude = {
      patient: {
        include: {
          identifiers: {
            where: { deletedAt: null },
            orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
            take: 1,
          },
        },
      },
      specialty: { select: { id: true, code: true, name: true } },
      doctor: {
        select: {
          id: true,
          shortCode: true,
          cmpNumber: true,
          user: { select: { firstName: true, lastName: true, secondLastName: true } },
        },
      },
      waitingQueueEntry: {
        select: { id: true, ticketNumber: true, queueDate: true, status: true },
      },
    } satisfies Prisma.AppointmentInclude;

    let matchedBy: 'APPOINTMENT_CODE' | 'TICKET_NUMBER' | 'MEDICAL_RECORD' | 'DOCUMENT_NUMBER' =
      'APPOINTMENT_CODE';

    // 1. Buscar por código de atención (CIT-...)
    let appointment = await this.prisma.appointment.findFirst({
      where: { appointmentCode: { equals: code, mode: 'insensitive' }, deletedAt: null },
      include: appointmentInclude,
    });

    // 2. Buscar por ticket de cola de hoy (ej. T-001)
    if (!appointment) {
      appointment = await this.prisma.appointment.findFirst({
        where: {
          deletedAt: null,
          waitingQueueEntry: { ticketNumber: { equals: code, mode: 'insensitive' } },
        },
        orderBy: { createdAt: 'desc' },
        include: appointmentInclude,
      });
      if (appointment) matchedBy = 'TICKET_NUMBER';
    }

    let patient = appointment?.patient ?? null;

    // 3. Buscar por N° de Historia Clínica (HC-...)
    if (!patient) {
      patient = await this.prisma.patient.findFirst({
        where: { medicalRecordNumber: { equals: code, mode: 'insensitive' }, deletedAt: null },
        include: {
          identifiers: {
            where: { deletedAt: null },
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            take: 1,
          },
        },
      });
      if (patient) matchedBy = 'MEDICAL_RECORD';
    }

    // 4. Buscar por DNI / documento de identidad
    if (!patient) {
      const ident = await this.prisma.patientIdentifier.findFirst({
        where: { identifierNumber: { equals: code, mode: 'insensitive' }, deletedAt: null },
        include: {
          patient: {
            include: {
              identifiers: {
                where: { deletedAt: null },
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
                take: 1,
              },
            },
          },
        },
      });
      if (ident?.patient && !ident.patient.deletedAt) {
        patient = ident.patient;
        matchedBy = 'DOCUMENT_NUMBER';
      }
    }

    if (!patient) {
      throw new NotFoundException({
        code: 'ATTENTION_OR_PATIENT_NOT_FOUND',
        message: `No se encontró ninguna atención ni paciente con el código "${code}".`,
      });
    }

    // Si encontramos al paciente por HC o DNI, traer su atención más reciente
    if (!appointment) {
      appointment = await this.prisma.appointment.findFirst({
        where: { patientId: patient.id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: appointmentInclude,
      });
    }

    // Servicio sugerido del tarifario según especialidad de la atención
    const suggestedService = appointment
      ? await this.prisma.serviceCatalog.findFirst({
          where: {
            specialtyId: appointment.specialtyId,
            isActive: true,
            deletedAt: null,
          },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            code: true,
            name: true,
            basePricePen: true,
            taxAffectation: true,
          },
        })
      : null;

    const pendingObligations = await this.listObligations({
      patientId: patient.id,
    });

    // Traer órdenes de laboratorio y recetas de la consulta vinculada (o las más recientes del paciente hoy)
    const linkedConsultation = appointment
      ? await this.prisma.consultation.findFirst({
          where: { appointmentId: appointment.id, deletedAt: null },
          select: {
            id: true,
            consultationCode: true,
            ancillaryOrders: {
              where: { deletedAt: null, status: { not: 'CANCELLED' } },
              orderBy: { orderedAt: 'desc' },
              select: {
                id: true,
                orderNumber: true,
                ancillaryType: true,
                requestedStudyName: true,
                status: true,
                studyLines: {
                  orderBy: { sortOrder: 'asc' },
                  select: { id: true, nameSnapshot: true, sectionSnapshot: true },
                },
              },
            },
            prescriptions: {
              where: { deletedAt: null },
              orderBy: { issuedAt: 'desc' },
              select: {
                id: true,
                prescriptionNumber: true,
                pharmacyPaymentStatus: true,
                issuedAt: true,
                items: {
                  orderBy: { sortOrder: 'asc' },
                  select: {
                    id: true,
                    medicationNameSnapshot: true,
                    concentrationSnapshot: true,
                    totalQuantity: true,
                    quantityUnit: true,
                    medication: { select: { unitPricePen: true } },
                  },
                },
              },
            },
          },
        })
      : null;

    const primaryId = patient.identifiers[0] ?? null;
    const fullName = [patient.firstName, patient.lastName, patient.secondLastName]
      .filter(Boolean)
      .join(' ');

    return {
      matchedBy,
      patient: {
        id: patient.id,
        medicalRecordNumber: patient.medicalRecordNumber,
        fullName,
        firstName: patient.firstName,
        lastName: patient.lastName,
        secondLastName: patient.secondLastName,
        biologicalSex: patient.biologicalSex,
        phone: patient.phone,
        primaryIdentifier: primaryId
          ? {
              identifierType: primaryId.identifierType,
              identifierNumber: primaryId.identifierNumber,
            }
          : null,
      },
      appointment: appointment
        ? {
            id: appointment.id,
            appointmentCode: appointment.appointmentCode,
            ticketNumber: appointment.waitingQueueEntry?.ticketNumber ?? null,
            startsAt: appointment.startsAt.toISOString(),
            status: appointment.status,
            specialty: appointment.specialty,
            doctor: {
              id: appointment.doctor.id,
              shortCode: appointment.doctor.shortCode,
              cmpNumber: appointment.doctor.cmpNumber,
              fullName: [
                appointment.doctor.user.firstName,
                appointment.doctor.user.lastName,
                appointment.doctor.user.secondLastName,
              ]
                .filter(Boolean)
                .join(' '),
            },
          }
        : null,
      suggestedService: suggestedService
        ? {
            id: suggestedService.id,
            code: suggestedService.code,
            name: suggestedService.name,
            basePricePen: suggestedService.basePricePen.toFixed(2),
            taxAffectation: suggestedService.taxAffectation,
          }
        : null,
      pendingObligations: pendingObligations.items.filter(
        (o) => o.obligationStatus === 'PENDING' || o.obligationStatus === 'PARTIAL',
      ),
      ancillaryOrders: (linkedConsultation?.ancillaryOrders ?? []).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        ancillaryType: o.ancillaryType,
        requestedStudyName: o.requestedStudyName ?? o.ancillaryType,
        status: o.status,
        studyLines: o.studyLines.map((ln) => ({
          id: ln.id,
          name: ln.nameSnapshot,
          section: ln.sectionSnapshot,
        })),
      })),
      prescriptions: (linkedConsultation?.prescriptions ?? []).map((rx) => {
        const mappedItems = rx.items.map((it) => {
          const qty = Number(it.totalQuantity);
          const unitPrice = it.medication?.unitPricePen
            ? Number(it.medication.unitPricePen)
            : null;
          const lineTotal = unitPrice !== null ? unitPrice * qty : null;
          return {
            id: it.id,
            name: it.medicationNameSnapshot,
            concentration: it.concentrationSnapshot,
            totalQuantity: qty,
            quantityUnit: it.quantityUnit,
            unitPricePen: unitPrice !== null ? unitPrice.toFixed(2) : null,
            lineTotalPen: lineTotal !== null ? lineTotal.toFixed(2) : null,
          };
        });
        const pricedSum = mappedItems.reduce(
          (acc, it) => acc + (it.lineTotalPen ? Number(it.lineTotalPen) : 0),
          0,
        );
        const hasAnyPricedItem = mappedItems.some((it) => it.unitPricePen !== null);
        return {
          id: rx.id,
          prescriptionNumber: rx.prescriptionNumber,
          pharmacyPaymentStatus: rx.pharmacyPaymentStatus as
            | 'PENDING_PAYMENT'
            | 'PAID_READY'
            | 'DISPENSED',
          issuedAt: rx.issuedAt.toISOString(),
          estimatedTotalPen: hasAnyPricedItem ? pricedSum.toFixed(2) : null,
          items: mappedItems,
        };
      }),
    };
  }

  async listReadyToCharge() {
    const nowLima = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const dayRange = limaDayRange(nowLima, nowLima);

    const consultations = await this.prisma.consultation.findMany({
      where: {
        deletedAt: null,
        startedAt: dayRange,
        OR: [
          { status: 'SIGNED_CLOSED' },
          { prescriptions: { some: { deletedAt: null } } },
        ],
      },
      orderBy: [{ signedAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        appointment: { select: { id: true, appointmentCode: true, status: true } },
        patient: {
          include: {
            identifiers: {
              where: { deletedAt: null },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
            },
          },
        },
        specialty: { select: { name: true } },
        doctor: {
          select: {
            user: { select: { firstName: true, lastName: true, secondLastName: true } },
          },
        },
        ancillaryOrders: {
          where: { deletedAt: null, status: { not: 'CANCELLED' } },
          select: { id: true },
        },
        prescriptions: {
          where: { deletedAt: null },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            prescriptionNumber: true,
            pharmacyPaymentStatus: true,
            issuedAt: true,
          },
        },
      },
    });

    if (consultations.length === 0) {
      return { items: [] };
    }

    const patientIds = Array.from(new Set(consultations.map((c) => c.patientId)));
    const paidToday = await this.prisma.payment.findMany({
      where: {
        patientId: { in: patientIds },
        status: 'COMPLETED',
        paidAt: dayRange,
      },
      select: { patientId: true, paidAt: true },
      orderBy: { paidAt: 'desc' },
    });
    const latestPayByPatient = new Map<string, Date>();
    for (const p of paidToday) {
      if (!latestPayByPatient.has(p.patientId)) {
        latestPayByPatient.set(p.patientId, p.paidAt);
      }
    }

    const items = consultations
      .filter((c) => {
        const lastPay = latestPayByPatient.get(c.patientId);
        const readyAt = c.signedAt ?? c.prescriptions[0]?.issuedAt ?? c.updatedAt;
        // Mostrar si no ha pagado hoy O si el médico finalizó/emitió receta después del último pago
        return !lastPay || readyAt.getTime() > lastPay.getTime();
      })
      .map((c) => ({
        consultationId: c.id,
        appointmentCode: c.appointment.appointmentCode,
        patientId: c.patientId,
        patientFullName: [c.patient.firstName, c.patient.lastName, c.patient.secondLastName]
          .filter(Boolean)
          .join(' '),
        medicalRecordNumber: c.patient.medicalRecordNumber,
        dni: c.patient.identifiers[0]?.identifierNumber ?? null,
        specialtyName: c.specialty.name,
        doctorName: [c.doctor.user.firstName, c.doctor.user.lastName, c.doctor.user.secondLastName]
          .filter(Boolean)
          .join(' '),
        isFinalized: c.status === 'SIGNED_CLOSED',
        labOrdersCount: c.ancillaryOrders.length,
        prescriptionCount: c.prescriptions.length,
        latestPrescriptionId: c.prescriptions[0]?.id ?? null,
        latestPrescriptionNumber: c.prescriptions[0]?.prescriptionNumber ?? null,
        readyAt: (c.signedAt ?? c.prescriptions[0]?.issuedAt ?? c.updatedAt).toISOString(),
      }));

    return { items };
  }

  // ============================================================================
  // MÉTODOS DE PAGO Y CAJAS REGISTRADORAS
  // ============================================================================

  async listPaymentMethods() {
    const items = await this.prisma.paymentMethod.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ isCashPhysical: 'desc' }, { code: 'asc' }],
    });
    return { items };
  }

  async listCashRegisters() {
    const registers = await this.prisma.cashRegister.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: { code: 'asc' },
      include: {
        closures: {
          where: { status: CashClosureStatus.OPEN },
          take: 1,
          include: {
            openedByUser: {
              select: { id: true, username: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });

    return {
      items: registers.map((reg) => ({
        id: reg.id,
        code: reg.code,
        name: reg.name,
        location: reg.location,
        status: reg.status,
        activeClosure: reg.closures[0]
          ? {
              id: reg.closures[0].id,
              closureNumber: reg.closures[0].closureNumber,
              status: reg.closures[0].status,
              openedAt: reg.closures[0].openedAt.toISOString(),
              openingBalancePen: reg.closures[0].openingBalancePen.toFixed(2),
              expectedCashPen: reg.closures[0].expectedCashPen.toFixed(2),
              totalNonCashPen: reg.closures[0].totalNonCashPen.toFixed(2),
              openedBy: reg.closures[0].openedByUser,
            }
          : null,
      })),
    };
  }

  // ============================================================================
  // TARIFARIO (services_catalog)
  // ============================================================================

  async listTariff(query: QueryTariffDto) {
    const where: Prisma.ServiceCatalogWhereInput = {
      deletedAt: null,
      ...(query.includeInactive ? {} : { isActive: true }),
      ...(query.serviceType ? { serviceType: query.serviceType } : {}),
      ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
      ...(query.q?.trim()
        ? {
            OR: [
              { code: { contains: query.q.trim(), mode: 'insensitive' } },
              { name: { contains: query.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const items = await this.prisma.serviceCatalog.findMany({
      where,
      include: {
        specialty: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return {
      items: items.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        description: s.description,
        serviceType: s.serviceType,
        specialty: s.specialty,
        basePricePen: s.basePricePen.toFixed(2),
        currency: s.currency,
        taxAffectation: s.taxAffectation,
        defaultDoctorFeePct: s.defaultDoctorFeePct.toFixed(2),
        isActive: s.isActive,
      })),
    };
  }

  async createTariffService(
    dto: CreateTariffServiceDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const code = dto.code.trim().toUpperCase();
    const basePriceCents = parseMoneyToCents(dto.basePricePen, 'basePricePen');
    const doctorFeeBps = dto.defaultDoctorFeePct
      ? parsePercentageToBps(dto.defaultDoctorFeePct, 'defaultDoctorFeePct')
      : 0n;

    if (dto.specialtyId) {
      const specialty = await this.prisma.specialty.findFirst({
        where: { id: dto.specialtyId, deletedAt: null },
      });
      if (!specialty) {
        throw new NotFoundException({
          code: 'SPECIALTY_NOT_FOUND',
          message: 'La especialidad indicada no existe.',
        });
      }
    }

    const existing = await this.prisma.serviceCatalog.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException({
        code: 'TARIFF_CODE_EXISTS',
        message: `Ya existe un servicio en el tarifario con el código ${code}.`,
      });
    }

    const created = await this.prisma.serviceCatalog.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        serviceType: dto.serviceType,
        specialtyId: dto.specialtyId ?? null,
        basePricePen: centsToDecimal(basePriceCents),
        taxAffectation: dto.taxAffectation ?? 'TAXED_IGV',
        defaultDoctorFeePct: centsToDecimal(doctorFeeBps),
        createdByUserId: actor.userId,
      },
      include: { specialty: { select: { id: true, code: true, name: true } } },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'TARIFF_SERVICE_CREATED',
      entityName: 'ServiceCatalog',
      entityId: created.id,
      request,
      newValues: {
        code: created.code,
        name: created.name,
        basePricePen: created.basePricePen.toFixed(2),
        defaultDoctorFeePct: created.defaultDoctorFeePct.toFixed(2),
      },
    });

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      description: created.description,
      serviceType: created.serviceType,
      specialty: created.specialty,
      basePricePen: created.basePricePen.toFixed(2),
      currency: created.currency,
      taxAffectation: created.taxAffectation,
      defaultDoctorFeePct: created.defaultDoctorFeePct.toFixed(2),
      isActive: created.isActive,
    };
  }

  async updateTariffService(
    id: string,
    dto: UpdateTariffServiceDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.serviceCatalog.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TARIFF_SERVICE_NOT_FOUND',
        message: 'Servicio del tarifario no encontrado.',
      });
    }

    const basePricePen =
      dto.basePricePen !== undefined
        ? centsToDecimal(parseMoneyToCents(dto.basePricePen, 'basePricePen'))
        : undefined;
    const defaultDoctorFeePct =
      dto.defaultDoctorFeePct !== undefined
        ? centsToDecimal(parsePercentageToBps(dto.defaultDoctorFeePct, 'defaultDoctorFeePct'))
        : undefined;

    const updated = await this.prisma.serviceCatalog.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.serviceType !== undefined ? { serviceType: dto.serviceType } : {}),
        ...(dto.specialtyId !== undefined ? { specialtyId: dto.specialtyId } : {}),
        ...(basePricePen !== undefined ? { basePricePen } : {}),
        ...(dto.taxAffectation !== undefined ? { taxAffectation: dto.taxAffectation } : {}),
        ...(defaultDoctorFeePct !== undefined ? { defaultDoctorFeePct } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedByUserId: actor.userId,
      },
      include: { specialty: { select: { id: true, code: true, name: true } } },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'TARIFF_SERVICE_UPDATED',
      entityName: 'ServiceCatalog',
      entityId: updated.id,
      request,
      previousValues: {
        basePricePen: existing.basePricePen.toFixed(2),
        defaultDoctorFeePct: existing.defaultDoctorFeePct.toFixed(2),
        isActive: existing.isActive,
      },
      newValues: {
        basePricePen: updated.basePricePen.toFixed(2),
        defaultDoctorFeePct: updated.defaultDoctorFeePct.toFixed(2),
        isActive: updated.isActive,
      },
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      serviceType: updated.serviceType,
      specialty: updated.specialty,
      basePricePen: updated.basePricePen.toFixed(2),
      currency: updated.currency,
      taxAffectation: updated.taxAffectation,
      defaultDoctorFeePct: updated.defaultDoctorFeePct.toFixed(2),
      isActive: updated.isActive,
    };
  }

  // ============================================================================
  // APERTURA, MOVIMIENTOS Y CIERRE DE CAJA
  // ============================================================================

  async openCashClosure(dto: OpenCashClosureDto, actor: AuthenticatedPrincipal, request: Request) {
    const openingCents = parseMoneyToCents(dto.openingBalancePen, 'openingBalancePen');

    const closure = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_REGISTER}::int, ${hashLockKey(dto.cashRegisterId)}::int)`;

      const register = await tx.cashRegister.findFirst({
        where: { id: dto.cashRegisterId, isActive: true, deletedAt: null },
      });
      if (!register) {
        throw new NotFoundException({
          code: 'CASH_REGISTER_NOT_FOUND',
          message: 'La caja registradora no existe o está inactiva.',
        });
      }

      const existingOpen = await tx.cashClosure.findFirst({
        where: { cashRegisterId: register.id, status: CashClosureStatus.OPEN },
      });
      if (existingOpen) {
        throw new ConflictException({
          code: 'CASH_REGISTER_ALREADY_OPEN',
          message: `La caja ${register.code} ya tiene un turno abierto (${existingOpen.closureNumber}).`,
        });
      }

      const created = await tx.cashClosure.create({
        data: {
          closureNumber: buildCode('CJA'),
          cashRegisterId: register.id,
          openedByUserId: actor.userId,
          status: CashClosureStatus.OPEN,
          openingBalancePen: centsToDecimal(openingCents),
          expectedCashPen: centsToDecimal(openingCents),
          totalNonCashPen: centsToDecimal(0n),
          notes: dto.notes?.trim() || null,
        },
        include: {
          cashRegister: { select: { id: true, code: true, name: true } },
          openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        },
      });

      await tx.cashRegister.update({
        where: { id: register.id },
        data: { status: CashRegisterStatus.OPEN, updatedByUserId: actor.userId },
      });

      if (openingCents > 0n) {
        await tx.cashMovement.create({
          data: {
            cashRegisterId: register.id,
            cashClosureId: created.id,
            movementType: CashMovementType.OPENING,
            direction: 'INFLOW',
            amountPen: centsToDecimal(openingCents),
            description: `Apertura de caja ${register.code} (${created.closureNumber})`,
            recordedByUserId: actor.userId,
          },
        });
      }

      return created;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CASH_CLOSURE_OPENED',
      entityName: 'CashClosure',
      entityId: closure.id,
      request,
      newValues: {
        closureNumber: closure.closureNumber,
        cashRegisterCode: closure.cashRegister.code,
        openingBalancePen: closure.openingBalancePen.toFixed(2),
      },
    });

    return this.formatCashClosureSummary(closure);
  }

  async createCashMovement(
    closureId: string,
    dto: CreateCashMovementDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const allowedManualTypes: CashMovementType[] = [
      CashMovementType.EXPENSE_OUTFLOW,
      CashMovementType.MANUAL_ADJUSTMENT,
    ];
    if (!allowedManualTypes.includes(dto.movementType)) {
      throw new BadRequestException({
        code: 'INVALID_MANUAL_MOVEMENT_TYPE',
        message:
          'Solo se permiten movimientos manuales de tipo EXPENSE_OUTFLOW o MANUAL_ADJUSTMENT.',
      });
    }

    const amountCents = parsePositiveMoneyToCents(dto.amountPen, 'amountPen');
    const direction: 'INFLOW' | 'OUTFLOW' =
      dto.movementType === CashMovementType.EXPENSE_OUTFLOW
        ? 'OUTFLOW'
        : dto.direction === 'OUTFLOW'
          ? 'OUTFLOW'
          : 'INFLOW';

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_CLOSURE}::int, ${hashLockKey(closureId)}::int)`;

      const closure = await tx.cashClosure.findUnique({ where: { id: closureId } });
      if (!closure) {
        throw new NotFoundException({
          code: 'CASH_CLOSURE_NOT_FOUND',
          message: 'El turno/cierre de caja no existe.',
        });
      }
      if (closure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'CASH_CLOSURE_CLOSED',
          message: 'No se pueden registrar movimientos sobre un cierre de caja cerrado.',
        });
      }

      const currentExpectedCents = parseMoneyToCents(closure.expectedCashPen);
      const nextExpectedCents =
        direction === 'INFLOW'
          ? currentExpectedCents + amountCents
          : currentExpectedCents - amountCents;

      if (nextExpectedCents < 0n) {
        throw new ConflictException({
          code: 'INSUFFICIENT_CASH_IN_DRAWER',
          message: `Efectivo insuficiente en caja. Disponible: S/ ${centsToMoneyString(currentExpectedCents)}, requerido: S/ ${centsToMoneyString(amountCents)}.`,
        });
      }

      const movement = await tx.cashMovement.create({
        data: {
          cashRegisterId: closure.cashRegisterId,
          cashClosureId: closure.id,
          movementType: dto.movementType,
          direction,
          amountPen: centsToDecimal(amountCents),
          description: dto.description.trim(),
          recordedByUserId: actor.userId,
          authorizedByUserId: actor.userId,
        },
      });

      const updatedClosure = await tx.cashClosure.update({
        where: { id: closure.id },
        data: { expectedCashPen: centsToDecimal(nextExpectedCents) },
      });

      return { movement, expectedCashPen: updatedClosure.expectedCashPen.toFixed(2) };
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CASH_MOVEMENT_RECORDED',
      entityName: 'CashMovement',
      entityId: result.movement.id,
      request,
      newValues: {
        cashClosureId: closureId,
        movementType: result.movement.movementType,
        direction: result.movement.direction,
        amountPen: result.movement.amountPen.toFixed(2),
        description: result.movement.description,
      },
    });

    return {
      id: result.movement.id,
      cashClosureId: result.movement.cashClosureId,
      movementType: result.movement.movementType,
      direction: result.movement.direction,
      amountPen: result.movement.amountPen.toFixed(2),
      description: result.movement.description,
      occurredAt: result.movement.occurredAt.toISOString(),
      expectedCashPen: result.expectedCashPen,
    };
  }

  async closeCashClosure(
    closureId: string,
    dto: CloseCashClosureDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const countedCashCents = parseMoneyToCents(dto.countedCashPen, 'countedCashPen');

    const closed = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_CLOSURE}::int, ${hashLockKey(closureId)}::int)`;

      const closure = await tx.cashClosure.findUnique({
        where: { id: closureId },
        include: {
          cashRegister: { select: { id: true, code: true, name: true } },
          openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        },
      });
      if (!closure) {
        throw new NotFoundException({
          code: 'CASH_CLOSURE_NOT_FOUND',
          message: 'El turno/cierre de caja no existe.',
        });
      }
      if (closure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'CASH_CLOSURE_ALREADY_CLOSED',
          message: `El cierre ${closure.closureNumber} ya se encuentra cerrado.`,
        });
      }

      const expectedCashCents = parseMoneyToCents(closure.expectedCashPen);
      const differenceCents = countedCashCents - expectedCashCents;

      const updated = await tx.cashClosure.update({
        where: { id: closure.id },
        data: {
          status: CashClosureStatus.CLOSED,
          closedAt: new Date(),
          closedByUserId: actor.userId,
          countedCashPen: centsToDecimal(countedCashCents),
          differencePen: centsToDecimal(differenceCents),
          notes: dto.notes?.trim() || closure.notes,
        },
        include: {
          cashRegister: { select: { id: true, code: true, name: true } },
          openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
          closedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        },
      });

      await tx.cashRegister.update({
        where: { id: closure.cashRegisterId },
        data: { status: CashRegisterStatus.CLOSED, updatedByUserId: actor.userId },
      });

      return updated;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CASH_CLOSURE_CLOSED',
      entityName: 'CashClosure',
      entityId: closed.id,
      request,
      newValues: {
        closureNumber: closed.closureNumber,
        expectedCashPen: closed.expectedCashPen.toFixed(2),
        countedCashPen: closed.countedCashPen?.toFixed(2) ?? '0.00',
        differencePen: closed.differencePen?.toFixed(2) ?? '0.00',
        totalNonCashPen: closed.totalNonCashPen.toFixed(2),
      },
    });

    return this.getCashClosureDetail(closed.id);
  }

  async listCashClosures(query: QueryCashClosuresDto) {
    const openedAt = limaDayRange(query.dateFrom, query.dateTo);
    const closures = await this.prisma.cashClosure.findMany({
      where: {
        ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
        ...(openedAt ? { openedAt } : {}),
      },
      include: {
        cashRegister: { select: { id: true, code: true, name: true } },
        openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        closedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: 100,
    });

    return {
      items: closures.map((c) => this.formatCashClosureSummary(c)),
    };
  }

  async getCashClosureDetail(closureId: string) {
    const closure = await this.prisma.cashClosure.findUnique({
      where: { id: closureId },
      include: {
        cashRegister: { select: { id: true, code: true, name: true } },
        openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        closedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        movements: {
          orderBy: { occurredAt: 'asc' },
          include: {
            recordedByUser: {
              select: { id: true, username: true, firstName: true, lastName: true },
            },
          },
        },
        payments: {
          include: {
            paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
          },
          orderBy: { paidAt: 'asc' },
        },
      },
    });

    if (!closure) {
      throw new NotFoundException({
        code: 'CASH_CLOSURE_NOT_FOUND',
        message: 'El cierre de caja solicitado no existe.',
      });
    }

    const methodMap = new Map<
      string,
      {
        code: string;
        name: string;
        isCashPhysical: boolean;
        paymentCount: number;
        grossCents: bigint;
        refundedCents: bigint;
      }
    >();

    for (const p of closure.payments) {
      if (p.status === PaymentStatus.VOIDED) continue;
      const existing = methodMap.get(p.paymentMethod.code) ?? {
        code: p.paymentMethod.code,
        name: p.paymentMethod.name,
        isCashPhysical: p.paymentMethod.isCashPhysical,
        paymentCount: 0,
        grossCents: 0n,
        refundedCents: 0n,
      };
      existing.paymentCount += 1;
      existing.grossCents += parseMoneyToCents(p.totalAmountPen);
      existing.refundedCents += parseMoneyToCents(p.refundedAmountPen);
      methodMap.set(p.paymentMethod.code, existing);
    }

    return {
      ...this.formatCashClosureSummary(closure),
      methodBreakdown: Array.from(methodMap.values()).map((m) => ({
        paymentMethodCode: m.code,
        paymentMethodName: m.name,
        isCashPhysical: m.isCashPhysical,
        paymentCount: m.paymentCount,
        grossAmountPen: centsToMoneyString(m.grossCents),
        refundedAmountPen: centsToMoneyString(m.refundedCents),
        netAmountPen: centsToMoneyString(m.grossCents - m.refundedCents),
      })),
      movements: closure.movements.map((m) => ({
        id: m.id,
        movementType: m.movementType,
        direction: m.direction,
        amountPen: m.amountPen.toFixed(2),
        description: m.description,
        paymentId: m.paymentId,
        occurredAt: m.occurredAt.toISOString(),
        recordedBy: m.recordedByUser,
      })),
    };
  }

  // ============================================================================
  // OBLIGACIONES FINANCIERAS (COBROS POR CITA Y VENTAS DIRECTAS)
  // ============================================================================

  async createAppointmentObligation(
    dto: CreateAppointmentObligationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const quantity = dto.quantity ?? 1;

    const obligation = await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: dto.appointmentId, deletedAt: null },
      });
      if (!appointment) {
        throw new NotFoundException({
          code: 'APPOINTMENT_NOT_FOUND',
          message: 'La cita indicada no existe.',
        });
      }

      const service = await tx.serviceCatalog.findFirst({
        where: { id: dto.serviceId, isActive: true, deletedAt: null },
      });
      if (!service) {
        throw new NotFoundException({
          code: 'TARIFF_SERVICE_NOT_FOUND',
          message: 'El servicio indicado no existe o está inactivo.',
        });
      }

      const existing = await tx.appointmentService.findUnique({
        where: {
          appointmentId_serviceId: {
            appointmentId: appointment.id,
            serviceId: service.id,
          },
        },
      });
      if (existing) {
        throw new ConflictException({
          code: 'APPOINTMENT_SERVICE_ALREADY_EXISTS',
          message: 'Este servicio ya fue cargado como obligación en la cita indicada.',
        });
      }

      const unitPriceCents = dto.unitPricePen
        ? parseMoneyToCents(dto.unitPricePen, 'unitPricePen')
        : parseMoneyToCents(service.basePricePen);
      const grossCents = unitPriceCents * BigInt(quantity);
      const discountCents = dto.discountPen
        ? parseMoneyToCents(dto.discountPen, 'discountPen')
        : 0n;

      if (discountCents > grossCents) {
        throw new BadRequestException({
          code: 'DISCOUNT_EXCEEDS_GROSS',
          message: 'El descuento no puede superar el monto bruto de la obligación.',
        });
      }
      if (discountCents > 0n && !dto.discountReason?.trim()) {
        throw new BadRequestException({
          code: 'DISCOUNT_REASON_REQUIRED',
          message: 'Debe especificar un motivo al aplicar un descuento.',
        });
      }

      const subtotalCents = grossCents - discountCents;

      return tx.appointmentService.create({
        data: {
          obligationCode: buildCode('OBL'),
          originType: 'APPOINTMENT',
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          performingDoctorId: appointment.doctorId,
          serviceId: service.id,
          quantity,
          unitPricePen: centsToDecimal(unitPriceCents),
          discountPen: centsToDecimal(discountCents),
          discountReason: dto.discountReason?.trim() || null,
          subtotalPen: centsToDecimal(subtotalCents),
          paidAmountPen: centsToDecimal(0n),
          obligationStatus: subtotalCents === 0n ? 'PAID' : 'PENDING',
          notes: dto.notes?.trim() || null,
          createdByUserId: actor.userId,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'OBLIGATION_CREATED',
      entityName: 'AppointmentService',
      entityId: obligation.id,
      request,
      newValues: {
        obligationCode: obligation.obligationCode,
        originType: obligation.originType,
        appointmentId: obligation.appointmentId,
        subtotalPen: obligation.subtotalPen.toFixed(2),
      },
    });

    return this.getObligationDetail(obligation.id);
  }

  async createDirectSaleObligation(
    dto: CreateDirectSaleObligationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const quantity = dto.quantity ?? 1;

    const obligation = await this.prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: dto.patientId, deletedAt: null },
      });
      if (!patient) {
        throw new NotFoundException({
          code: 'PATIENT_NOT_FOUND',
          message: 'El paciente indicado no existe.',
        });
      }

      const service = await tx.serviceCatalog.findFirst({
        where: { id: dto.serviceId, isActive: true, deletedAt: null },
      });
      if (!service) {
        throw new NotFoundException({
          code: 'TARIFF_SERVICE_NOT_FOUND',
          message: 'El servicio indicado no existe o está inactivo.',
        });
      }

      if (dto.performingDoctorId) {
        const doc = await tx.doctor.findFirst({
          where: { id: dto.performingDoctorId, deletedAt: null },
        });
        if (!doc) {
          throw new NotFoundException({
            code: 'DOCTOR_NOT_FOUND',
            message: 'El médico indicado no existe.',
          });
        }
      }

      const unitPriceCents = dto.unitPricePen
        ? parseMoneyToCents(dto.unitPricePen, 'unitPricePen')
        : parseMoneyToCents(service.basePricePen);
      const grossCents = unitPriceCents * BigInt(quantity);
      const discountCents = dto.discountPen
        ? parseMoneyToCents(dto.discountPen, 'discountPen')
        : 0n;

      if (discountCents > grossCents) {
        throw new BadRequestException({
          code: 'DISCOUNT_EXCEEDS_GROSS',
          message: 'El descuento no puede superar el monto bruto de la venta.',
        });
      }
      if (discountCents > 0n && !dto.discountReason?.trim()) {
        throw new BadRequestException({
          code: 'DISCOUNT_REASON_REQUIRED',
          message: 'Debe especificar un motivo al aplicar un descuento.',
        });
      }

      const subtotalCents = grossCents - discountCents;

      return tx.appointmentService.create({
        data: {
          obligationCode: buildCode('VTA'),
          originType: dto.ancillaryOrderId ? 'ANCILLARY' : 'DIRECT_SALE',
          appointmentId: null,
          patientId: patient.id,
          performingDoctorId: dto.performingDoctorId ?? null,
          ancillaryOrderId: dto.ancillaryOrderId ?? null,
          serviceId: service.id,
          quantity,
          unitPricePen: centsToDecimal(unitPriceCents),
          discountPen: centsToDecimal(discountCents),
          discountReason: dto.discountReason?.trim() || null,
          subtotalPen: centsToDecimal(subtotalCents),
          paidAmountPen: centsToDecimal(0n),
          obligationStatus: subtotalCents === 0n ? 'PAID' : 'PENDING',
          notes: dto.notes?.trim() || null,
          createdByUserId: actor.userId,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DIRECT_SALE_OBLIGATION_CREATED',
      entityName: 'AppointmentService',
      entityId: obligation.id,
      request,
      newValues: {
        obligationCode: obligation.obligationCode,
        originType: obligation.originType,
        patientId: obligation.patientId,
        subtotalPen: obligation.subtotalPen.toFixed(2),
      },
    });

    return this.getObligationDetail(obligation.id);
  }

  async applyObligationDiscount(
    obligationId: string,
    dto: ApplyObligationDiscountDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const newDiscountCents = parseMoneyToCents(dto.discountPen, 'discountPen');

    const { oldDiscountPen, newSubtotalPen } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_OBLIGATION}::int, ${hashLockKey(obligationId)}::int)`;

      const obl = await tx.appointmentService.findUnique({ where: { id: obligationId } });
      if (!obl) {
        throw new NotFoundException({
          code: 'OBLIGATION_NOT_FOUND',
          message: 'La obligación financiera no existe.',
        });
      }
      if (obl.obligationStatus === 'CANCELLED') {
        throw new ConflictException({
          code: 'OBLIGATION_CANCELLED',
          message: 'No se puede aplicar descuento a una obligación cancelada.',
        });
      }

      const unitPriceCents = parseMoneyToCents(obl.unitPricePen);
      const grossCents = unitPriceCents * BigInt(obl.quantity);
      const paidCents = parseMoneyToCents(obl.paidAmountPen);

      if (newDiscountCents > grossCents) {
        throw new BadRequestException({
          code: 'DISCOUNT_EXCEEDS_GROSS',
          message: 'El descuento supera el monto bruto de la obligación.',
        });
      }

      const nextSubtotalCents = grossCents - newDiscountCents;
      if (nextSubtotalCents < paidCents) {
        throw new ConflictException({
          code: 'DISCOUNT_BELOW_PAID_AMOUNT',
          message: `El neto resultante (S/ ${centsToMoneyString(nextSubtotalCents)}) no puede ser menor al monto ya pagado (S/ ${centsToMoneyString(paidCents)}). Realice una devolución primero.`,
        });
      }

      const nextStatus =
        paidCents === nextSubtotalCents ? 'PAID' : paidCents > 0n ? 'PARTIAL' : 'PENDING';

      await tx.appointmentService.update({
        where: { id: obl.id },
        data: {
          discountPen: centsToDecimal(newDiscountCents),
          discountReason: dto.discountReason.trim(),
          subtotalPen: centsToDecimal(nextSubtotalCents),
          obligationStatus: nextStatus,
        },
      });

      return {
        oldDiscountPen: obl.discountPen.toFixed(2),
        newSubtotalPen: centsToMoneyString(nextSubtotalCents),
      };
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'OBLIGATION_DISCOUNT_APPLIED',
      entityName: 'AppointmentService',
      entityId: obligationId,
      request,
      previousValues: { discountPen: oldDiscountPen },
      newValues: {
        discountPen: centsToMoneyString(newDiscountCents),
        discountReason: dto.discountReason.trim(),
        subtotalPen: newSubtotalPen,
      },
    });

    return this.getObligationDetail(obligationId);
  }

  async cancelObligation(
    obligationId: string,
    dto: CancelObligationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_OBLIGATION}::int, ${hashLockKey(obligationId)}::int)`;

      const obl = await tx.appointmentService.findUnique({ where: { id: obligationId } });
      if (!obl) {
        throw new NotFoundException({
          code: 'OBLIGATION_NOT_FOUND',
          message: 'La obligación financiera no existe.',
        });
      }
      if (obl.obligationStatus === 'CANCELLED') {
        throw new ConflictException({
          code: 'OBLIGATION_ALREADY_CANCELLED',
          message: 'La obligación ya se encuentra cancelada.',
        });
      }

      const paidCents = parseMoneyToCents(obl.paidAmountPen);
      if (paidCents > 0n) {
        throw new ConflictException({
          code: 'OBLIGATION_HAS_PAYMENTS',
          message:
            'No se puede cancelar una obligación con pagos vigentes. Anule o devuelva los pagos primero.',
        });
      }

      await tx.appointmentService.update({
        where: { id: obl.id },
        data: {
          obligationStatus: 'CANCELLED',
          cancelledReason: dto.reason.trim(),
          cancelledAt: new Date(),
          cancelledByUserId: actor.userId,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'OBLIGATION_CANCELLED',
      entityName: 'AppointmentService',
      entityId: obligationId,
      request,
      newValues: { reason: dto.reason.trim() },
    });

    return this.getObligationDetail(obligationId);
  }

  async listObligations(query: QueryObligationsDto) {
    const createdAt = limaDayRange(query.dateFrom, query.dateTo);
    const items = await this.prisma.appointmentService.findMany({
      where: {
        ...(query.patientId ? { patientId: query.patientId } : {}),
        ...(query.appointmentId ? { appointmentId: query.appointmentId } : {}),
        ...(query.doctorId ? { performingDoctorId: query.doctorId } : {}),
        ...(query.status ? { obligationStatus: query.status.toUpperCase() } : {}),
        ...(query.originType ? { originType: query.originType.toUpperCase() } : {}),
        ...(createdAt ? { createdAt } : {}),
      },
      include: {
        service: { select: { id: true, code: true, name: true, serviceType: true } },
        patient: {
          select: { id: true, medicalRecordNumber: true, firstName: true, lastName: true },
        },
        appointment: {
          select: { id: true, appointmentCode: true, startsAt: true, status: true },
        },
        performingDoctor: {
          select: {
            id: true,
            shortCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        paymentAllocations: {
          include: {
            payment: {
              select: {
                id: true,
                paymentNumber: true,
                status: true,
                totalAmountPen: true,
                refundedAmountPen: true,
                paidAt: true,
                paymentMethod: { select: { code: true, name: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    return {
      items: items.map((o) => this.formatObligation(o)),
    };
  }

  async getObligationDetail(obligationId: string) {
    const obl = await this.prisma.appointmentService.findUnique({
      where: { id: obligationId },
      include: {
        service: {
          select: {
            id: true,
            code: true,
            name: true,
            serviceType: true,
            defaultDoctorFeePct: true,
          },
        },
        patient: {
          select: { id: true, medicalRecordNumber: true, firstName: true, lastName: true },
        },
        appointment: {
          select: { id: true, appointmentCode: true, startsAt: true, status: true },
        },
        performingDoctor: {
          select: {
            id: true,
            shortCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        paymentAllocations: {
          include: {
            payment: {
              select: {
                id: true,
                paymentNumber: true,
                paymentGroupCode: true,
                status: true,
                totalAmountPen: true,
                refundedAmountPen: true,
                externalReference: true,
                paidAt: true,
                voidReason: true,
                refundReason: true,
                paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!obl) {
      throw new NotFoundException({
        code: 'OBLIGATION_NOT_FOUND',
        message: 'La obligación financiera solicitada no existe.',
      });
    }

    return this.formatObligation(obl);
  }

  // ============================================================================
  // PAGOS COMPLETOS, PARCIALES Y COMBINADOS (CON IDEMPOTENCIA Y TRANSACCIÓN)
  // ============================================================================

  async payObligation(
    obligationId: string,
    dto: PayObligationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!dto.legs || dto.legs.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_PAYMENT_LEGS',
        message: 'Debe indicar al menos un medio de pago.',
      });
    }

    const parsedLegs = dto.legs.map((leg, idx) => {
      const amountCents = parsePositiveMoneyToCents(leg.amountPen, `legs[${idx}].amountPen`);
      const canonicalMethodCode = normalizePaymentMethodCode(leg.paymentMethodCode);
      const effectiveIdempotencyKey =
        leg.idempotencyKey?.trim() ||
        (dto.idempotencyKey?.trim() ? `${dto.idempotencyKey.trim()}#${idx + 1}` : null);
      return {
        index: idx,
        amountCents,
        canonicalMethodCode,
        externalReference: leg.externalReference?.trim() || null,
        effectiveIdempotencyKey,
      };
    });

    const totalLegsCents = parsedLegs.reduce((acc, l) => acc + l.amountCents, 0n);

    const txResult = await this.prisma.$transaction(async (tx) => {
      // 1. Lock the obligation first to serialize concurrent payments on the same debt
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_OBLIGATION}::int, ${hashLockKey(obligationId)}::int)`;

      const obligation = await tx.appointmentService.findUnique({
        where: { id: obligationId },
        include: {
          service: true,
          appointment: { select: { id: true, patientId: true, doctorId: true } },
        },
      });
      if (!obligation) {
        throw new NotFoundException({
          code: 'OBLIGATION_NOT_FOUND',
          message: 'La obligación financiera indicada no existe.',
        });
      }

      // 2. Idempotency check (prevent duplicate payments on client retries)
      const providedKeys = parsedLegs
        .map((l) => l.effectiveIdempotencyKey)
        .filter((k): k is string => Boolean(k));

      if (providedKeys.length > 0) {
        const existingPayments = await tx.payment.findMany({
          where: { idempotencyKey: { in: providedKeys } },
          include: {
            paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
            allocations: true,
          },
          orderBy: { createdAt: 'asc' },
        });

        if (existingPayments.length > 0) {
          const allMatchCount = existingPayments.length === parsedLegs.length;
          const allMatchObligation = existingPayments.every((p) =>
            p.allocations.some((a) => a.appointmentServiceId === obligationId),
          );
          const existingSumCents = existingPayments.reduce(
            (acc, p) => acc + parseMoneyToCents(p.totalAmountPen),
            0n,
          );

          if (allMatchCount && allMatchObligation && existingSumCents === totalLegsCents) {
            return {
              idempotentReplay: true,
              createdPaymentIds: existingPayments.map((p) => p.id),
              paymentGroupCode: existingPayments[0]?.paymentGroupCode ?? null,
            };
          }

          throw new ConflictException({
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            message:
              'La clave de idempotencia ya fue utilizada con otra obligación o un monto distinto.',
          });
        }
      }

      if (obligation.obligationStatus === 'CANCELLED') {
        throw new ConflictException({
          code: 'OBLIGATION_CANCELLED',
          message: 'No se pueden registrar pagos sobre una obligación cancelada.',
        });
      }

      const subtotalCents = parseMoneyToCents(obligation.subtotalPen);
      const paidCents = parseMoneyToCents(obligation.paidAmountPen);
      const pendingCents = subtotalCents - paidCents;

      if (pendingCents <= 0n) {
        throw new ConflictException({
          code: 'OBLIGATION_ALREADY_PAID',
          message: 'Esta obligación ya se encuentra pagada en su totalidad.',
        });
      }

      if (totalLegsCents > pendingCents) {
        throw new ConflictException({
          code: 'PAYMENT_EXCEEDS_PENDING_BALANCE',
          message: `El total a pagar (S/ ${centsToMoneyString(totalLegsCents)}) supera el saldo pendiente de la obligación (S/ ${centsToMoneyString(pendingCents)}).`,
        });
      }

      const patientId = obligation.patientId ?? obligation.appointment?.patientId;
      if (!patientId) {
        throw new BadRequestException({
          code: 'OBLIGATION_MISSING_PATIENT',
          message: 'La obligación no tiene un paciente asociado.',
        });
      }

      // 3. Resolve & lock OPEN cash closure
      const closure = await this.resolveOpenCashClosureTx(tx, dto.cashClosureId, actor.userId);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_CLOSURE}::int, ${hashLockKey(closure.id)}::int)`;

      const lockedClosure = await tx.cashClosure.findUnique({ where: { id: closure.id } });
      if (!lockedClosure || lockedClosure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'CASH_CLOSURE_CLOSED',
          message: 'El turno de caja seleccionado ya está cerrado. Abra un turno de caja.',
        });
      }

      // 4. Resolve & validate payment methods
      const methodCodes = Array.from(new Set(parsedLegs.map((l) => l.canonicalMethodCode)));
      const dbMethods = await tx.paymentMethod.findMany({
        where: { code: { in: methodCodes }, isActive: true, deletedAt: null },
      });
      const methodByCode = new Map(dbMethods.map((m) => [m.code, m]));

      for (const leg of parsedLegs) {
        const method = methodByCode.get(leg.canonicalMethodCode);
        if (!method) {
          throw new BadRequestException({
            code: 'PAYMENT_METHOD_NOT_FOUND',
            message: `Método de pago no válido o inactivo: ${leg.canonicalMethodCode}.`,
          });
        }
        if (method.requiresReference && !leg.externalReference) {
          throw new BadRequestException({
            code: 'EXTERNAL_REFERENCE_REQUIRED',
            message: `El método ${method.name} requiere un número de operación o referencia externa.`,
          });
        }
      }

      const performingDoctorId =
        obligation.performingDoctorId ?? obligation.appointment?.doctorId ?? null;
      const doctorFeeBps = performingDoctorId
        ? parsePercentageToBps(obligation.service.defaultDoctorFeePct)
        : 0n;

      const paymentGroupCode = parsedLegs.length > 1 ? buildCode('GRP') : null;
      const receiptType = dto.receiptType ?? ReceiptDocumentType.NOTA_VENTA;
      const seriesMetaKey =
        receiptType === ReceiptDocumentType.FACTURA
          ? 'receipt_series_factura'
          : receiptType === ReceiptDocumentType.BOLETA
            ? 'receipt_series_boleta'
            : 'receipt_series_nota_venta';
      const defaultSeries =
        receiptType === ReceiptDocumentType.FACTURA
          ? 'F001'
          : receiptType === ReceiptDocumentType.BOLETA
            ? 'B001'
            : 'NV01';
      const seriesRow = await tx.systemMetadata.findUnique({
        where: { key: seriesMetaKey },
        select: { value: true },
      });
      const receiptSeries = (seriesRow?.value || defaultSeries).trim().toUpperCase();

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_REGISTER}::int, ${hashLockKey(`receipt:${receiptType}:${receiptSeries}`)}::int)`;
      const lastCorrelativeAgg = await tx.payment.aggregate({
        where: { receiptType, receiptSeries },
        _max: { receiptCorrelative: true },
      });
      let nextCorrelative = (lastCorrelativeAgg._max.receiptCorrelative ?? 0) + 1;

      let cashInflowCents = 0n;
      let nonCashInflowCents = 0n;
      const createdPaymentIds: string[] = [];

      // 5. Create ONE independent Payment + PaymentAllocation (+ CashMovement if physical cash) per leg
      for (const leg of parsedLegs) {
        const method = methodByCode.get(leg.canonicalMethodCode)!;
        const doctorFeeCents = performingDoctorId
          ? computeFeeCentsFromBps(leg.amountCents, doctorFeeBps)
          : 0n;
        const isTaxedIgv = obligation.service.taxAffectation === TaxAffectationType.TAXED_IGV;
        // Si es gravado con IGV 18% (incluido en precio), desglosar base imponible e IGV
        const baseCents = isTaxedIgv
          ? (leg.amountCents * 100n + 59n) / 118n
          : leg.amountCents;
        const taxCents = leg.amountCents - baseCents;
        const assignedCorrelative = nextCorrelative;
        nextCorrelative += 1;

        const payment = await tx.payment.create({
          data: {
            paymentNumber: buildCode('PAG'),
            paymentGroupCode,
            idempotencyKey: leg.effectiveIdempotencyKey,
            patientId,
            cashRegisterId: lockedClosure.cashRegisterId,
            cashClosureId: lockedClosure.id,
            paymentMethodId: method.id,
            status: PaymentStatus.COMPLETED,
            subtotalPen: centsToDecimal(baseCents),
            discountPen: centsToDecimal(0n),
            taxPen: centsToDecimal(taxCents),
            totalAmountPen: centsToDecimal(leg.amountCents),
            refundedAmountPen: centsToDecimal(0n),
            externalReference: leg.externalReference,
            payerDocumentType: dto.payerDocumentType ?? null,
            payerDocumentNumber: dto.payerDocumentNumber?.trim() || null,
            payerName: dto.payerName?.trim() || null,
            payerAddress: dto.payerAddress?.trim() || null,
            payerEmail: dto.payerEmail?.trim() || null,
            receiptType,
            receiptSeries,
            receiptCorrelative: assignedCorrelative,
            notes: dto.notes?.trim() || null,
            cashierUserId: actor.userId,
          },
        });

        await tx.paymentAllocation.create({
          data: {
            paymentId: payment.id,
            serviceId: obligation.serviceId,
            appointmentServiceId: obligation.id,
            performingDoctorId,
            quantity: obligation.quantity,
            allocatedAmountPen: centsToDecimal(leg.amountCents),
            refundedAmountPen: centsToDecimal(0n),
            doctorFeeAmountPen: centsToDecimal(doctorFeeCents),
            refundedDoctorFeePen: centsToDecimal(0n),
          },
        });

        if (method.isCashPhysical) {
          cashInflowCents += leg.amountCents;
          await tx.cashMovement.create({
            data: {
              cashRegisterId: lockedClosure.cashRegisterId,
              cashClosureId: lockedClosure.id,
              paymentId: payment.id,
              movementType: CashMovementType.PAYMENT_INFLOW,
              direction: 'INFLOW',
              amountPen: centsToDecimal(leg.amountCents),
              description: `Cobro ${payment.paymentNumber} (${method.name}) - ${obligation.service.name}`,
              recordedByUserId: actor.userId,
            },
          });
        } else {
          nonCashInflowCents += leg.amountCents;
        }

        createdPaymentIds.push(payment.id);
      }

      // 6. Update cash closure running totals
      const nextExpectedCashCents =
        parseMoneyToCents(lockedClosure.expectedCashPen) + cashInflowCents;
      const nextNonCashCents =
        parseMoneyToCents(lockedClosure.totalNonCashPen) + nonCashInflowCents;

      await tx.cashClosure.update({
        where: { id: lockedClosure.id },
        data: {
          expectedCashPen: centsToDecimal(nextExpectedCashCents),
          totalNonCashPen: centsToDecimal(nextNonCashCents),
        },
      });

      // 7. Update obligation financial state ONLY (clinical appointment.status is NEVER touched)
      const nextPaidCents = paidCents + totalLegsCents;
      const nextObligationStatus = nextPaidCents === subtotalCents ? 'PAID' : 'PARTIAL';

      await tx.appointmentService.update({
        where: { id: obligation.id },
        data: {
          paidAmountPen: centsToDecimal(nextPaidCents),
          obligationStatus: nextObligationStatus,
        },
      });

      return {
        idempotentReplay: false,
        createdPaymentIds,
        paymentGroupCode,
      };
    });

    if (!txResult.idempotentReplay) {
      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: parsedLegs.length > 1 ? 'COMBINED_PAYMENT_RECORDED' : 'PAYMENT_RECORDED',
        entityName: 'AppointmentService',
        entityId: obligationId,
        request,
        newValues: {
          paymentIds: txResult.createdPaymentIds,
          paymentGroupCode: txResult.paymentGroupCode,
          totalPaidPen: centsToMoneyString(totalLegsCents),
          legs: parsedLegs.map((l) => ({
            method: l.canonicalMethodCode,
            amountPen: centsToMoneyString(l.amountCents),
          })),
        },
      });

      // Paso 2 (no bloqueante): emitir comprobante electrónico si está habilitado
      if (this.electronicBillingService) {
        for (const createdPaymentId of txResult.createdPaymentIds) {
          try {
            await this.electronicBillingService.emitForPayment(createdPaymentId, actor, request);
          } catch {
            // Nunca bloquear ni revertir el cobro en caja por fallas del facturador externo
          }
        }
      }
    }

    const updatedObligation = await this.getObligationDetail(obligationId);
    const payments = await this.prisma.payment.findMany({
      where: { id: { in: txResult.createdPaymentIds } },
      include: {
        paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
        allocations: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    return {
      idempotentReplay: txResult.idempotentReplay,
      paymentGroupCode: txResult.paymentGroupCode,
      obligation: updatedObligation,
      payments: payments.map((p) => this.formatPayment(p)),
    };
  }

  // ============================================================================
  // ANULACIÓN JUSTIFICADA Y DEVOLUCIÓN (CON TRAZABILIDAD)
  // ============================================================================

  async voidPayment(
    paymentId: string,
    dto: VoidPaymentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const voided = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          paymentMethod: true,
          cashClosure: true,
          allocations: true,
        },
      });
      if (!payment) {
        throw new NotFoundException({
          code: 'PAYMENT_NOT_FOUND',
          message: 'El pago indicado no existe.',
        });
      }
      if (payment.status !== PaymentStatus.COMPLETED) {
        throw new ConflictException({
          code: 'PAYMENT_CANNOT_BE_VOIDED',
          message: `El pago ${payment.paymentNumber} tiene estado ${payment.status} y no puede anularse.`,
        });
      }
      if (parseMoneyToCents(payment.refundedAmountPen) > 0n) {
        throw new ConflictException({
          code: 'PAYMENT_HAS_REFUNDS',
          message:
            'Un pago con devoluciones previas no puede anularse; registre una devolución del saldo.',
        });
      }
      if (payment.cashClosure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'PAYMENT_IN_CLOSED_SHIFT',
          message:
            'No se puede anular un pago de un cierre de caja ya cerrado. Registre una devolución en el turno de caja abierto.',
        });
      }
      if (payment.allocations.some((a) => a.doctorSettlementId !== null)) {
        throw new ConflictException({
          code: 'PAYMENT_ALREADY_SETTLED',
          message: 'No se puede anular un pago que ya forma parte de una liquidación médica.',
        });
      }

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_CLOSURE}::int, ${hashLockKey(payment.cashClosureId)}::int)`;

      const paymentCents = parseMoneyToCents(payment.totalAmountPen);
      const lockedClosure = await tx.cashClosure.findUnique({
        where: { id: payment.cashClosureId },
      });
      if (!lockedClosure || lockedClosure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'PAYMENT_IN_CLOSED_SHIFT',
          message: 'El turno de caja se cerró antes de completar la anulación.',
        });
      }

      if (payment.paymentMethod.isCashPhysical) {
        const currentExpected = parseMoneyToCents(lockedClosure.expectedCashPen);
        if (currentExpected < paymentCents) {
          throw new ConflictException({
            code: 'INSUFFICIENT_CASH_IN_DRAWER',
            message: 'Efectivo insuficiente en caja para revertir este cobro en efectivo.',
          });
        }
        await tx.cashClosure.update({
          where: { id: lockedClosure.id },
          data: { expectedCashPen: centsToDecimal(currentExpected - paymentCents) },
        });
        await tx.cashMovement.create({
          data: {
            cashRegisterId: lockedClosure.cashRegisterId,
            cashClosureId: lockedClosure.id,
            paymentId: payment.id,
            movementType: CashMovementType.REFUND_OUTFLOW,
            direction: 'OUTFLOW',
            amountPen: centsToDecimal(paymentCents),
            description: `Anulación ${payment.paymentNumber}: ${dto.reason.trim()}`,
            recordedByUserId: actor.userId,
            authorizedByUserId: actor.userId,
          },
        });
      } else {
        const currentNonCash = parseMoneyToCents(lockedClosure.totalNonCashPen);
        const nextNonCash = currentNonCash >= paymentCents ? currentNonCash - paymentCents : 0n;
        await tx.cashClosure.update({
          where: { id: lockedClosure.id },
          data: { totalNonCashPen: centsToDecimal(nextNonCash) },
        });
      }

      for (const alloc of payment.allocations) {
        if (!alloc.appointmentServiceId) continue;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_OBLIGATION}::int, ${hashLockKey(alloc.appointmentServiceId)}::int)`;
        const obl = await tx.appointmentService.findUnique({
          where: { id: alloc.appointmentServiceId },
        });
        if (!obl) continue;
        const oblPaidCents = parseMoneyToCents(obl.paidAmountPen);
        const allocCents = parseMoneyToCents(alloc.allocatedAmountPen);
        const nextOblPaidCents = oblPaidCents >= allocCents ? oblPaidCents - allocCents : 0n;
        const nextStatus = nextOblPaidCents === 0n ? 'PENDING' : 'PARTIAL';
        await tx.appointmentService.update({
          where: { id: obl.id },
          data: {
            paidAmountPen: centsToDecimal(nextOblPaidCents),
            obligationStatus: nextStatus,
          },
        });
      }

      return tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.VOIDED,
          voidedAt: new Date(),
          voidReason: dto.reason.trim(),
          voidedByUserId: actor.userId,
        },
        include: {
          paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
          allocations: true,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PAYMENT_VOIDED',
      entityName: 'Payment',
      entityId: voided.id,
      request,
      newValues: {
        paymentNumber: voided.paymentNumber,
        amountPen: voided.totalAmountPen.toFixed(2),
        voidReason: dto.reason.trim(),
      },
    });

    if (this.electronicBillingService) {
      try {
        await this.electronicBillingService.voidElectronicPayment(
          voided.id,
          dto.reason.trim(),
          actor,
          request,
        );
      } catch {
        // Anulación local ya fue registrada; cualquier error externo queda auditado para regularización
      }
    }

    const refreshedVoided = await this.prisma.payment.findUnique({
      where: { id: voided.id },
      include: {
        paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
        allocations: true,
      },
    });

    return this.formatPayment(refreshedVoided ?? voided);
  }

  async retryElectronicBilling(
    paymentId: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!this.electronicBillingService) {
      throw new BadRequestException({
        code: 'ELECTRONIC_BILLING_UNAVAILABLE',
        message: 'El servicio de facturación electrónica no está inicializado.',
      });
    }

    await this.electronicBillingService.emitForPayment(paymentId, actor, request, {
      isRetry: true,
    });

    const updated = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
        allocations: {
          include: {
            service: { select: { id: true, code: true, name: true, taxAffectation: true } },
          },
        },
      },
    });

    if (!updated) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'El pago indicado no existe.',
      });
    }

    return this.formatPayment(updated);
  }

  async refundPayment(
    paymentId: string,
    dto: RefundPaymentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const refundCents = parsePositiveMoneyToCents(dto.amountPen, 'amountPen');

    const refunded = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          paymentMethod: true,
          allocations: true,
        },
      });
      if (!payment) {
        throw new NotFoundException({
          code: 'PAYMENT_NOT_FOUND',
          message: 'El pago indicado no existe.',
        });
      }
      if (
        payment.status !== PaymentStatus.COMPLETED &&
        payment.status !== PaymentStatus.PARTIALLY_REFUNDED
      ) {
        throw new ConflictException({
          code: 'PAYMENT_CANNOT_BE_REFUNDED',
          message: `El pago ${payment.paymentNumber} tiene estado ${payment.status} y no admite devoluciones.`,
        });
      }
      if (payment.allocations.some((a) => a.doctorSettlementId !== null)) {
        throw new ConflictException({
          code: 'PAYMENT_ALREADY_SETTLED',
          message: 'No se puede devolver un pago que ya está vinculado a una liquidación médica.',
        });
      }

      const totalCents = parseMoneyToCents(payment.totalAmountPen);
      const alreadyRefundedCents = parseMoneyToCents(payment.refundedAmountPen);
      const remainingCents = totalCents - alreadyRefundedCents;

      if (refundCents > remainingCents) {
        throw new ConflictException({
          code: 'REFUND_EXCEEDS_REMAINING',
          message: `La devolución (S/ ${centsToMoneyString(refundCents)}) supera el saldo devolvible del pago (S/ ${centsToMoneyString(remainingCents)}).`,
        });
      }

      // Resolve current OPEN cash closure to record the refund outflow
      const targetClosure = await this.resolveOpenCashClosureTx(
        tx,
        dto.cashClosureId,
        actor.userId,
      );
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_CASH_CLOSURE}::int, ${hashLockKey(targetClosure.id)}::int)`;

      const lockedClosure = await tx.cashClosure.findUnique({
        where: { id: targetClosure.id },
      });
      if (!lockedClosure || lockedClosure.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'CASH_CLOSURE_CLOSED',
          message: 'Debe existir un turno de caja abierto para registrar la devolución.',
        });
      }

      if (payment.paymentMethod.isCashPhysical) {
        const currentExpected = parseMoneyToCents(lockedClosure.expectedCashPen);
        if (currentExpected < refundCents) {
          throw new ConflictException({
            code: 'INSUFFICIENT_CASH_IN_DRAWER',
            message: `Efectivo insuficiente en caja para devolver S/ ${centsToMoneyString(refundCents)} (disponible: S/ ${centsToMoneyString(currentExpected)}).`,
          });
        }
        await tx.cashClosure.update({
          where: { id: lockedClosure.id },
          data: { expectedCashPen: centsToDecimal(currentExpected - refundCents) },
        });
        await tx.cashMovement.create({
          data: {
            cashRegisterId: lockedClosure.cashRegisterId,
            cashClosureId: lockedClosure.id,
            paymentId: payment.id,
            movementType: CashMovementType.REFUND_OUTFLOW,
            direction: 'OUTFLOW',
            amountPen: centsToDecimal(refundCents),
            description: `Devolución ${payment.paymentNumber}: ${dto.reason.trim()}`,
            recordedByUserId: actor.userId,
            authorizedByUserId: actor.userId,
          },
        });
      } else if (payment.cashClosureId === lockedClosure.id) {
        const currentNonCash = parseMoneyToCents(lockedClosure.totalNonCashPen);
        const nextNonCash = currentNonCash >= refundCents ? currentNonCash - refundCents : 0n;
        await tx.cashClosure.update({
          where: { id: lockedClosure.id },
          data: { totalNonCashPen: centsToDecimal(nextNonCash) },
        });
      }

      // Distribute refund across allocations (typically 1 allocation per payment)
      let remainingToAllocate = refundCents;
      for (let i = 0; i < payment.allocations.length; i += 1) {
        const alloc = payment.allocations[i]!;
        const allocTotal = parseMoneyToCents(alloc.allocatedAmountPen);
        const allocAlreadyRef = parseMoneyToCents(alloc.refundedAmountPen);
        const allocAvail = allocTotal - allocAlreadyRef;
        if (allocAvail <= 0n || remainingToAllocate <= 0n) continue;

        const allocRefund =
          i === payment.allocations.length - 1 || remainingToAllocate <= allocAvail
            ? remainingToAllocate > allocAvail
              ? allocAvail
              : remainingToAllocate
            : allocAvail;

        remainingToAllocate -= allocRefund;

        const allocFeeTotal = parseMoneyToCents(alloc.doctorFeeAmountPen);
        const nextAllocRefunded = allocAlreadyRef + allocRefund;
        const nextAllocRefundedFee = computeProportionalCents(
          nextAllocRefunded,
          allocFeeTotal,
          allocTotal,
        );

        await tx.paymentAllocation.update({
          where: { id: alloc.id },
          data: {
            refundedAmountPen: centsToDecimal(nextAllocRefunded),
            refundedDoctorFeePen: centsToDecimal(nextAllocRefundedFee),
          },
        });

        if (alloc.appointmentServiceId) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS_OBLIGATION}::int, ${hashLockKey(alloc.appointmentServiceId)}::int)`;
          const obl = await tx.appointmentService.findUnique({
            where: { id: alloc.appointmentServiceId },
          });
          if (obl) {
            const oblPaid = parseMoneyToCents(obl.paidAmountPen);
            const nextOblPaid = oblPaid >= allocRefund ? oblPaid - allocRefund : 0n;
            const nextStatus = nextOblPaid === 0n ? 'PENDING' : 'PARTIAL';
            await tx.appointmentService.update({
              where: { id: obl.id },
              data: {
                paidAmountPen: centsToDecimal(nextOblPaid),
                obligationStatus: nextStatus,
              },
            });
          }
        }
      }

      const nextRefundedCents = alreadyRefundedCents + refundCents;
      const nextStatus =
        nextRefundedCents === totalCents
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED;

      return tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmountPen: centsToDecimal(nextRefundedCents),
          status: nextStatus,
          refundedAt: new Date(),
          refundReason: dto.reason.trim(),
          refundedByUserId: actor.userId,
        },
        include: {
          paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
          allocations: true,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PAYMENT_REFUNDED',
      entityName: 'Payment',
      entityId: refunded.id,
      request,
      newValues: {
        paymentNumber: refunded.paymentNumber,
        refundedIncrementPen: centsToMoneyString(refundCents),
        totalRefundedPen: refunded.refundedAmountPen.toFixed(2),
        status: refunded.status,
        reason: dto.reason.trim(),
      },
    });

    return this.formatPayment(refunded);
  }

  async listPayments(query: QueryPaymentsDto) {
    const paidAt = limaDayRange(query.dateFrom, query.dateTo);
    const normalizedMethod = query.paymentMethodCode
      ? normalizePaymentMethodCode(query.paymentMethodCode)
      : undefined;

    const payments = await this.prisma.payment.findMany({
      where: {
        ...(query.patientId ? { patientId: query.patientId } : {}),
        ...(query.cashClosureId ? { cashClosureId: query.cashClosureId } : {}),
        ...(query.status ? { status: query.status.toUpperCase() as PaymentStatus } : {}),
        ...(normalizedMethod ? { paymentMethod: { code: normalizedMethod } } : {}),
        ...(paidAt ? { paidAt } : {}),
      },
      include: {
        patient: {
          select: { id: true, medicalRecordNumber: true, firstName: true, lastName: true },
        },
        paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
        cashierUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        allocations: {
          include: {
            service: { select: { id: true, code: true, name: true, taxAffectation: true } },
            appointmentService: { select: { id: true, obligationCode: true, originType: true } },
          },
        },
      },
      orderBy: { paidAt: 'desc' },
      take: 150,
    });

    return {
      items: payments.map((p) => ({
        ...this.formatPayment(p),
        patient: p.patient,
        cashier: p.cashierUser,
      })),
    };
  }

  // ============================================================================
  // LIQUIDACIÓN DE HONORARIOS MÉDICOS
  // ============================================================================

  async createDoctorSettlement(
    dto: CreateDoctorSettlementDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const periodStart = new Date(`${dto.periodStart.slice(0, 10)}T00:00:00.000Z`);
    const periodEnd = new Date(`${dto.periodEnd.slice(0, 10)}T00:00:00.000Z`);
    if (periodEnd < periodStart) {
      throw new BadRequestException({
        code: 'INVALID_SETTLEMENT_PERIOD',
        message: 'La fecha de fin del periodo no puede ser anterior a la fecha de inicio.',
      });
    }

    const retentionsCents = dto.retentionsPen
      ? parseMoneyToCents(dto.retentionsPen, 'retentionsPen')
      : 0n;

    const paidAtRange = limaDayRange(dto.periodStart, dto.periodEnd);

    const settlement = await this.prisma.$transaction(async (tx) => {
      const doctor = await tx.doctor.findFirst({
        where: { id: dto.doctorId, deletedAt: null },
        include: { user: { select: { firstName: true, lastName: true } } },
      });
      if (!doctor) {
        throw new NotFoundException({
          code: 'DOCTOR_NOT_FOUND',
          message: 'El médico indicado no existe.',
        });
      }

      const eligibleAllocations = await tx.paymentAllocation.findMany({
        where: {
          performingDoctorId: doctor.id,
          doctorSettlementId: null,
          payment: {
            status: { not: PaymentStatus.VOIDED },
            ...(paidAtRange ? { paidAt: paidAtRange } : {}),
          },
        },
      });

      const netEligible = eligibleAllocations.filter((a) => {
        const netFee =
          parseMoneyToCents(a.doctorFeeAmountPen) - parseMoneyToCents(a.refundedDoctorFeePen);
        return netFee > 0n;
      });

      if (netEligible.length === 0) {
        throw new ConflictException({
          code: 'NO_UNSETTLED_FEES_FOUND',
          message:
            'No existen honorarios pendientes de liquidar para este médico en el periodo indicado.',
        });
      }

      let grossProducedCents = 0n;
      let grossFeeCents = 0n;
      for (const alloc of netEligible) {
        grossProducedCents +=
          parseMoneyToCents(alloc.allocatedAmountPen) - parseMoneyToCents(alloc.refundedAmountPen);
        grossFeeCents +=
          parseMoneyToCents(alloc.doctorFeeAmountPen) -
          parseMoneyToCents(alloc.refundedDoctorFeePen);
      }

      if (retentionsCents > grossFeeCents) {
        throw new BadRequestException({
          code: 'RETENTIONS_EXCEED_GROSS_FEE',
          message: 'Las retenciones no pueden superar el honorario bruto calculado.',
        });
      }

      const netPayableCents = grossFeeCents - retentionsCents;

      const created = await tx.doctorSettlement.create({
        data: {
          settlementNumber: buildCode('LIQ'),
          doctorId: doctor.id,
          periodStart,
          periodEnd,
          status: SettlementStatus.DRAFT,
          grossProducedPen: centsToDecimal(grossProducedCents),
          grossFeePen: centsToDecimal(grossFeeCents),
          retentionsPen: centsToDecimal(retentionsCents),
          netPayablePen: centsToDecimal(netPayableCents),
          notes: dto.notes?.trim() || null,
          createdByUserId: actor.userId,
        },
        include: {
          doctor: {
            select: {
              id: true,
              shortCode: true,
              cmpNumber: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
      });

      await tx.paymentAllocation.updateMany({
        where: { id: { in: netEligible.map((a) => a.id) } },
        data: { doctorSettlementId: created.id },
      });

      return { created, allocationCount: netEligible.length };
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_SETTLEMENT_CREATED',
      entityName: 'DoctorSettlement',
      entityId: settlement.created.id,
      request,
      newValues: {
        settlementNumber: settlement.created.settlementNumber,
        doctorId: settlement.created.doctorId,
        allocationCount: settlement.allocationCount,
        netPayablePen: settlement.created.netPayablePen.toFixed(2),
      },
    });

    return {
      ...this.formatSettlement(settlement.created),
      allocationCount: settlement.allocationCount,
    };
  }

  async updateDoctorSettlementStatus(
    settlementId: string,
    dto: UpdateDoctorSettlementStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.doctorSettlement.findUnique({ where: { id: settlementId } });
      if (!existing) {
        throw new NotFoundException({
          code: 'SETTLEMENT_NOT_FOUND',
          message: 'La liquidación médica no existe.',
        });
      }

      if (
        existing.status === SettlementStatus.PAID ||
        existing.status === SettlementStatus.CANCELLED
      ) {
        throw new ConflictException({
          code: 'SETTLEMENT_FINALIZED',
          message: `La liquidación ${existing.settlementNumber} ya está en estado ${existing.status}.`,
        });
      }

      if (dto.status === SettlementStatus.CANCELLED) {
        await tx.paymentAllocation.updateMany({
          where: { doctorSettlementId: existing.id },
          data: { doctorSettlementId: null },
        });
      }

      const now = new Date();
      return tx.doctorSettlement.update({
        where: { id: existing.id },
        data: {
          status: dto.status,
          ...(dto.status === SettlementStatus.APPROVED
            ? { approvedAt: now, approvedByUserId: actor.userId }
            : {}),
          ...(dto.status === SettlementStatus.PAID
            ? {
                approvedAt: existing.approvedAt ?? now,
                approvedByUserId: existing.approvedByUserId ?? actor.userId,
                paidAt: now,
              }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
          updatedByUserId: actor.userId,
        },
        include: {
          doctor: {
            select: {
              id: true,
              shortCode: true,
              cmpNumber: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
          _count: { select: { paymentAllocations: true } },
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_SETTLEMENT_STATUS_UPDATED',
      entityName: 'DoctorSettlement',
      entityId: updated.id,
      request,
      newValues: {
        settlementNumber: updated.settlementNumber,
        status: updated.status,
      },
    });

    return {
      ...this.formatSettlement(updated),
      allocationCount: updated._count.paymentAllocations,
    };
  }

  async listDoctorSettlements(query: QueryDoctorSettlementsDto) {
    const items = await this.prisma.doctorSettlement.findMany({
      where: {
        ...(query.doctorId ? { doctorId: query.doctorId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        doctor: {
          select: {
            id: true,
            shortCode: true,
            cmpNumber: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        _count: { select: { paymentAllocations: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return {
      items: items.map((s) => ({
        ...this.formatSettlement(s),
        allocationCount: s._count.paymentAllocations,
      })),
    };
  }

  // ============================================================================
  // HELPERS INTERNOS
  // ============================================================================

  private async resolveOpenCashClosureTx(
    tx: Prisma.TransactionClient,
    cashClosureId: string | undefined,
    userId: string,
  ) {
    if (cashClosureId) {
      const explicit = await tx.cashClosure.findUnique({ where: { id: cashClosureId } });
      if (!explicit || explicit.status !== CashClosureStatus.OPEN) {
        throw new ConflictException({
          code: 'CASH_CLOSURE_NOT_OPEN',
          message: 'El cierre de caja indicado no existe o no se encuentra abierto.',
        });
      }
      return explicit;
    }

    const userOpen = await tx.cashClosure.findFirst({
      where: { openedByUserId: userId, status: CashClosureStatus.OPEN },
      orderBy: { openedAt: 'desc' },
    });
    if (userOpen) return userOpen;

    const anyOpen = await tx.cashClosure.findFirst({
      where: { status: CashClosureStatus.OPEN },
      orderBy: { openedAt: 'desc' },
    });
    if (!anyOpen) {
      throw new ConflictException({
        code: 'NO_OPEN_CASH_CLOSURE',
        message:
          'No hay ninguna caja abierta. Debe abrir un turno de caja antes de cobrar o devolver.',
      });
    }
    return anyOpen;
  }

  private formatCashClosureSummary(c: {
    id: string;
    closureNumber: string;
    status: CashClosureStatus;
    openedAt: Date;
    closedAt: Date | null;
    openingBalancePen: Prisma.Decimal;
    expectedCashPen: Prisma.Decimal;
    countedCashPen: Prisma.Decimal | null;
    differencePen: Prisma.Decimal | null;
    totalNonCashPen: Prisma.Decimal;
    currency: string;
    notes: string | null;
    cashRegister: { id: string; code: string; name: string };
    openedByUser: { id: string; username: string; firstName: string; lastName: string };
    closedByUser?: { id: string; username: string; firstName: string; lastName: string } | null;
  }) {
    return {
      id: c.id,
      closureNumber: c.closureNumber,
      status: c.status,
      cashRegister: c.cashRegister,
      openedBy: c.openedByUser,
      closedBy: c.closedByUser ?? null,
      openedAt: c.openedAt.toISOString(),
      closedAt: c.closedAt?.toISOString() ?? null,
      openingBalancePen: c.openingBalancePen.toFixed(2),
      expectedCashPen: c.expectedCashPen.toFixed(2),
      countedCashPen: c.countedCashPen?.toFixed(2) ?? null,
      differencePen: c.differencePen?.toFixed(2) ?? null,
      totalNonCashPen: c.totalNonCashPen.toFixed(2),
      currency: c.currency,
      notes: c.notes,
    };
  }

  private formatObligation(o: {
    id: string;
    obligationCode: string | null;
    originType: string;
    appointmentId: string | null;
    patientId: string | null;
    performingDoctorId: string | null;
    ancillaryOrderId: string | null;
    quantity: number;
    unitPricePen: Prisma.Decimal;
    discountPen: Prisma.Decimal;
    discountReason: string | null;
    subtotalPen: Prisma.Decimal;
    paidAmountPen: Prisma.Decimal;
    obligationStatus: string;
    currency: string;
    notes: string | null;
    cancelledReason: string | null;
    cancelledAt: Date | null;
    createdAt: Date;
    service: { id: string; code: string; name: string; serviceType: string };
    patient: {
      id: string;
      medicalRecordNumber: string;
      firstName: string;
      lastName: string;
    } | null;
    appointment: { id: string; appointmentCode: string; startsAt: Date; status: string } | null;
    performingDoctor: {
      id: string;
      shortCode: string;
      user: { firstName: string; lastName: string };
    } | null;
    paymentAllocations: Array<{
      id: string;
      allocatedAmountPen: Prisma.Decimal;
      refundedAmountPen: Prisma.Decimal;
      doctorFeeAmountPen: Prisma.Decimal;
      refundedDoctorFeePen: Prisma.Decimal;
      payment: {
        id: string;
        paymentNumber: string;
        paymentGroupCode?: string | null;
        status: PaymentStatus;
        totalAmountPen: Prisma.Decimal;
        refundedAmountPen: Prisma.Decimal;
        paidAt: Date;
        paymentMethod: { code: string; name: string };
      };
    }>;
  }) {
    const subtotalCents = parseMoneyToCents(o.subtotalPen);
    const paidCents = parseMoneyToCents(o.paidAmountPen);
    const pendingCents =
      o.obligationStatus === 'CANCELLED'
        ? 0n
        : subtotalCents >= paidCents
          ? subtotalCents - paidCents
          : 0n;

    return {
      id: o.id,
      obligationCode: o.obligationCode,
      originType: o.originType,
      obligationStatus: o.obligationStatus,
      appointment: o.appointment
        ? {
            id: o.appointment.id,
            appointmentCode: o.appointment.appointmentCode,
            startsAt: o.appointment.startsAt.toISOString(),
            clinicalStatus: o.appointment.status,
          }
        : null,
      patient: o.patient,
      performingDoctor: o.performingDoctor
        ? {
            id: o.performingDoctor.id,
            shortCode: o.performingDoctor.shortCode,
            fullName: `${o.performingDoctor.user.firstName} ${o.performingDoctor.user.lastName}`,
          }
        : null,
      service: o.service,
      quantity: o.quantity,
      unitPricePen: o.unitPricePen.toFixed(2),
      discountPen: o.discountPen.toFixed(2),
      discountReason: o.discountReason,
      subtotalPen: o.subtotalPen.toFixed(2),
      paidAmountPen: o.paidAmountPen.toFixed(2),
      pendingAmountPen: centsToMoneyString(pendingCents),
      currency: o.currency,
      notes: o.notes,
      cancelledReason: o.cancelledReason,
      cancelledAt: o.cancelledAt?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      allocations: o.paymentAllocations.map((a) => ({
        allocationId: a.id,
        allocatedAmountPen: a.allocatedAmountPen.toFixed(2),
        refundedAmountPen: a.refundedAmountPen.toFixed(2),
        doctorFeeAmountPen: a.doctorFeeAmountPen.toFixed(2),
        refundedDoctorFeePen: a.refundedDoctorFeePen.toFixed(2),
        payment: {
          id: a.payment.id,
          paymentNumber: a.payment.paymentNumber,
          paymentGroupCode: a.payment.paymentGroupCode ?? null,
          status: a.payment.status,
          totalAmountPen: a.payment.totalAmountPen.toFixed(2),
          refundedAmountPen: a.payment.refundedAmountPen.toFixed(2),
          paidAt: a.payment.paidAt.toISOString(),
          paymentMethodCode: a.payment.paymentMethod.code,
          paymentMethodName: a.payment.paymentMethod.name,
        },
      })),
    };
  }

  private formatPayment(p: {
    id: string;
    paymentNumber: string;
    paymentGroupCode: string | null;
    idempotencyKey: string | null;
    patientId: string;
    cashRegisterId: string;
    cashClosureId: string;
    status: PaymentStatus;
    subtotalPen?: Prisma.Decimal;
    discountPen?: Prisma.Decimal;
    taxPen?: Prisma.Decimal;
    totalAmountPen: Prisma.Decimal;
    refundedAmountPen: Prisma.Decimal;
    currency: string;
    externalReference: string | null;
    payerDocumentNumber?: string | null;
    payerName?: string | null;
    payerAddress?: string | null;
    payerEmail?: string | null;
    receiptType?: ReceiptDocumentType;
    receiptSeries?: string | null;
    receiptCorrelative?: number | null;
    billingMode?: BillingMode;
    externalProvider?: string | null;
    externalCpeStatus?: ExternalCpeStatus;
    externalSeriesNumber?: string | null;
    sunatPdfUrl?: string | null;
    sunatTicketPdfUrl?: string | null;
    sunatXmlUrl?: string | null;
    sunatCdrUrl?: string | null;
    minioPdfKey?: string | null;
    minioXmlKey?: string | null;
    minioCdrKey?: string | null;
    externalErrorMessage?: string | null;
    externalSentAt?: Date | null;
    paidAt: Date;
    voidedAt: Date | null;
    voidReason: string | null;
    refundedAt: Date | null;
    refundReason: string | null;
    notes: string | null;
    paymentMethod: { code: string; name: string; isCashPhysical: boolean };
    allocations: Array<{
      id: string;
      serviceId: string;
      appointmentServiceId: string | null;
      performingDoctorId: string | null;
      quantity?: number;
      allocatedAmountPen: Prisma.Decimal;
      refundedAmountPen: Prisma.Decimal;
      doctorFeeAmountPen: Prisma.Decimal;
      refundedDoctorFeePen: Prisma.Decimal;
      service?: { id: string; code: string; name: string; taxAffectation?: TaxAffectationType };
    }>;
  }) {
    const totalCents = parseMoneyToCents(p.totalAmountPen);
    const refundedCents = parseMoneyToCents(p.refundedAmountPen);
    const netCents = p.status === PaymentStatus.VOIDED ? 0n : totalCents - refundedCents;
    const receiptType = p.receiptType ?? ReceiptDocumentType.NOTA_VENTA;
    const receiptDisplayNumber =
      p.receiptSeries && p.receiptCorrelative
        ? `${p.receiptSeries}-${String(p.receiptCorrelative).padStart(6, '0')}`
        : p.paymentNumber;

    return {
      id: p.id,
      paymentNumber: p.paymentNumber,
      paymentGroupCode: p.paymentGroupCode,
      idempotencyKey: p.idempotencyKey,
      patientId: p.patientId,
      cashRegisterId: p.cashRegisterId,
      cashClosureId: p.cashClosureId,
      status: p.status,
      paymentMethodCode: p.paymentMethod.code,
      paymentMethodName: p.paymentMethod.name,
      isCashPhysical: p.paymentMethod.isCashPhysical,
      subtotalPen: p.subtotalPen ? p.subtotalPen.toFixed(2) : p.totalAmountPen.toFixed(2),
      discountPen: p.discountPen ? p.discountPen.toFixed(2) : '0.00',
      taxPen: p.taxPen ? p.taxPen.toFixed(2) : '0.00',
      totalAmountPen: p.totalAmountPen.toFixed(2),
      refundedAmountPen: p.refundedAmountPen.toFixed(2),
      netAmountPen: centsToMoneyString(netCents),
      currency: p.currency,
      externalReference: p.externalReference,
      payerDocumentNumber: p.payerDocumentNumber ?? null,
      payerName: p.payerName ?? null,
      payerAddress: p.payerAddress ?? null,
      payerEmail: p.payerEmail ?? null,
      receiptType,
      receiptSeries: p.receiptSeries ?? null,
      receiptCorrelative: p.receiptCorrelative ?? null,
      receiptDisplayNumber,
      billingMode: p.billingMode ?? BillingMode.INTERNAL,
      externalProvider: p.externalProvider ?? null,
      externalCpeStatus: p.externalCpeStatus ?? ExternalCpeStatus.NOT_APPLICABLE,
      externalSeriesNumber: p.externalSeriesNumber ?? null,
      sunatPdfUrl: p.sunatPdfUrl ?? null,
      sunatTicketPdfUrl: p.sunatTicketPdfUrl ?? null,
      sunatXmlUrl: p.sunatXmlUrl ?? null,
      sunatCdrUrl: p.sunatCdrUrl ?? null,
      minioPdfKey: p.minioPdfKey ?? null,
      minioXmlKey: p.minioXmlKey ?? null,
      minioCdrKey: p.minioCdrKey ?? null,
      externalErrorMessage: p.externalErrorMessage ?? null,
      externalSentAt: p.externalSentAt?.toISOString() ?? null,
      paidAt: p.paidAt.toISOString(),
      voidedAt: p.voidedAt?.toISOString() ?? null,
      voidReason: p.voidReason,
      refundedAt: p.refundedAt?.toISOString() ?? null,
      refundReason: p.refundReason,
      notes: p.notes,
      allocations: p.allocations.map((a) => ({
        id: a.id,
        serviceId: a.serviceId,
        serviceCode: a.service?.code ?? null,
        serviceName: a.service?.name ?? null,
        taxAffectation: a.service?.taxAffectation ?? null,
        quantity: a.quantity ?? 1,
        obligationId: a.appointmentServiceId,
        performingDoctorId: a.performingDoctorId,
        allocatedAmountPen: a.allocatedAmountPen.toFixed(2),
        refundedAmountPen: a.refundedAmountPen.toFixed(2),
        doctorFeeAmountPen: a.doctorFeeAmountPen.toFixed(2),
        refundedDoctorFeePen: a.refundedDoctorFeePen.toFixed(2),
      })),
    };
  }

  private formatSettlement(s: {
    id: string;
    settlementNumber: string;
    doctorId: string;
    periodStart: Date;
    periodEnd: Date;
    status: SettlementStatus;
    grossProducedPen: Prisma.Decimal;
    grossFeePen: Prisma.Decimal;
    retentionsPen: Prisma.Decimal;
    netPayablePen: Prisma.Decimal;
    currency: string;
    approvedAt: Date | null;
    paidAt: Date | null;
    notes: string | null;
    createdAt: Date;
    doctor: {
      id: string;
      shortCode: string;
      cmpNumber: string;
      user: { firstName: string; lastName: string };
    };
  }) {
    return {
      id: s.id,
      settlementNumber: s.settlementNumber,
      doctor: {
        id: s.doctor.id,
        shortCode: s.doctor.shortCode,
        cmpNumber: s.doctor.cmpNumber,
        fullName: `${s.doctor.user.firstName} ${s.doctor.user.lastName}`,
      },
      periodStart: s.periodStart.toISOString().slice(0, 10),
      periodEnd: s.periodEnd.toISOString().slice(0, 10),
      status: s.status,
      grossProducedPen: s.grossProducedPen.toFixed(2),
      grossFeePen: s.grossFeePen.toFixed(2),
      retentionsPen: s.retentionsPen.toFixed(2),
      netPayablePen: s.netPayablePen.toFixed(2),
      currency: s.currency,
      approvedAt: s.approvedAt?.toISOString() ?? null,
      paidAt: s.paidAt?.toISOString() ?? null,
      notes: s.notes,
      createdAt: s.createdAt.toISOString(),
    };
  }
}
