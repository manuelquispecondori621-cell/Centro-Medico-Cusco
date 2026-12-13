import { Injectable } from '@nestjs/common';
import { CashClosureStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { FinancialReportQueryDto } from './dto/cash.dto';
import { centsToMoneyString, parseMoneyToCents, parseSignedMoneyToCents } from './money.util';

function toLimaDateKey(date: Date): string {
  // America/Lima is fixed UTC-5 (no DST)
  const shifted = new Date(date.getTime() - 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function limaRange(query: FinancialReportQueryDto): { gte?: Date; lte?: Date } | undefined {
  if (!query.dateFrom && !query.dateTo) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (query.dateFrom) {
    range.gte = new Date(`${query.dateFrom.slice(0, 10)}T00:00:00.000-05:00`);
  }
  if (query.dateTo) {
    range.lte = new Date(`${query.dateTo.slice(0, 10)}T23:59:59.999-05:00`);
  }
  return range;
}

@Injectable()
export class CashReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 1. Ingresos por día (America/Lima, exact BigInt céntimos)
   */
  async getDailyIncomeReport(query: FinancialReportQueryDto) {
    const paidAt = limaRange(query);

    const payments = await this.prisma.payment.findMany({
      where: {
        status: { not: PaymentStatus.VOIDED },
        ...(paidAt ? { paidAt } : {}),
        ...(query.userId ? { cashierUserId: query.userId } : {}),
        ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
        ...(query.doctorId
          ? { allocations: { some: { performingDoctorId: query.doctorId } } }
          : {}),
      },
      include: {
        paymentMethod: { select: { isCashPhysical: true } },
      },
      orderBy: { paidAt: 'asc' },
    });

    const dayMap = new Map<
      string,
      {
        date: string;
        paymentCount: number;
        grossCents: bigint;
        refundedCents: bigint;
        cashNetCents: bigint;
        nonCashNetCents: bigint;
      }
    >();

    let grandGross = 0n;
    let grandRefunded = 0n;

    for (const p of payments) {
      const key = toLimaDateKey(p.paidAt);
      const gross = parseMoneyToCents(p.totalAmountPen);
      const refunded = parseMoneyToCents(p.refundedAmountPen);
      const net = gross - refunded;

      grandGross += gross;
      grandRefunded += refunded;

      const entry = dayMap.get(key) ?? {
        date: key,
        paymentCount: 0,
        grossCents: 0n,
        refundedCents: 0n,
        cashNetCents: 0n,
        nonCashNetCents: 0n,
      };
      entry.paymentCount += 1;
      entry.grossCents += gross;
      entry.refundedCents += refunded;
      if (p.paymentMethod.isCashPhysical) {
        entry.cashNetCents += net;
      } else {
        entry.nonCashNetCents += net;
      }
      dayMap.set(key, entry);
    }

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        totalPayments: payments.length,
        grossIncomePen: centsToMoneyString(grandGross),
        refundedPen: centsToMoneyString(grandRefunded),
        netIncomePen: centsToMoneyString(grandGross - grandRefunded),
      },
      items: Array.from(dayMap.values()).map((d) => ({
        date: d.date,
        paymentCount: d.paymentCount,
        grossIncomePen: centsToMoneyString(d.grossCents),
        refundedPen: centsToMoneyString(d.refundedCents),
        netIncomePen: centsToMoneyString(d.grossCents - d.refundedCents),
        cashNetPen: centsToMoneyString(d.cashNetCents),
        nonCashNetPen: centsToMoneyString(d.nonCashNetCents),
      })),
    };
  }

  /**
   * 2. Ingresos por método de pago (Efectivo, Yape, Plin, POS, Transferencia)
   */
  async getIncomeByMethodReport(query: FinancialReportQueryDto) {
    const paidAt = limaRange(query);

    const [methods, payments] = await Promise.all([
      this.prisma.paymentMethod.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: [{ isCashPhysical: 'desc' }, { code: 'asc' }],
      }),
      this.prisma.payment.findMany({
        where: {
          status: { not: PaymentStatus.VOIDED },
          ...(paidAt ? { paidAt } : {}),
          ...(query.userId ? { cashierUserId: query.userId } : {}),
          ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
          ...(query.doctorId
            ? { allocations: { some: { performingDoctorId: query.doctorId } } }
            : {}),
        },
        include: {
          paymentMethod: { select: { code: true, name: true, isCashPhysical: true } },
        },
      }),
    ]);

    const map = new Map<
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

    for (const m of methods) {
      map.set(m.code, {
        code: m.code,
        name: m.name,
        isCashPhysical: m.isCashPhysical,
        paymentCount: 0,
        grossCents: 0n,
        refundedCents: 0n,
      });
    }

    let grandGross = 0n;
    let grandRefunded = 0n;

    for (const p of payments) {
      const gross = parseMoneyToCents(p.totalAmountPen);
      const refunded = parseMoneyToCents(p.refundedAmountPen);
      grandGross += gross;
      grandRefunded += refunded;

      const entry = map.get(p.paymentMethod.code) ?? {
        code: p.paymentMethod.code,
        name: p.paymentMethod.name,
        isCashPhysical: p.paymentMethod.isCashPhysical,
        paymentCount: 0,
        grossCents: 0n,
        refundedCents: 0n,
      };
      entry.paymentCount += 1;
      entry.grossCents += gross;
      entry.refundedCents += refunded;
      map.set(p.paymentMethod.code, entry);
    }

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        grossIncomePen: centsToMoneyString(grandGross),
        refundedPen: centsToMoneyString(grandRefunded),
        netIncomePen: centsToMoneyString(grandGross - grandRefunded),
      },
      items: Array.from(map.values()).map((m) => ({
        paymentMethodCode: m.code,
        paymentMethodName: m.name,
        isCashPhysical: m.isCashPhysical,
        paymentCount: m.paymentCount,
        grossIncomePen: centsToMoneyString(m.grossCents),
        refundedPen: centsToMoneyString(m.refundedCents),
        netIncomePen: centsToMoneyString(m.grossCents - m.refundedCents),
      })),
    };
  }

  /**
   * 3. Producción por médico
   */
  async getDoctorProductionReport(query: FinancialReportQueryDto) {
    const paidAt = limaRange(query);

    const allocations = await this.prisma.paymentAllocation.findMany({
      where: {
        performingDoctorId: query.doctorId ? query.doctorId : { not: null },
        payment: {
          status: { not: PaymentStatus.VOIDED },
          ...(paidAt ? { paidAt } : {}),
          ...(query.userId ? { cashierUserId: query.userId } : {}),
        },
      },
      include: {
        performingDoctor: {
          select: {
            id: true,
            shortCode: true,
            cmpNumber: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    const map = new Map<
      string,
      {
        doctorId: string;
        shortCode: string;
        cmpNumber: string;
        fullName: string;
        allocationCount: number;
        obligationIds: Set<string>;
        grossProducedCents: bigint;
        netProducedCents: bigint;
        netDoctorFeeCents: bigint;
        settledFeeCents: bigint;
        unsettledFeeCents: bigint;
      }
    >();

    for (const a of allocations) {
      if (!a.performingDoctor) continue;
      const doc = a.performingDoctor;
      const grossAlloc = parseMoneyToCents(a.allocatedAmountPen);
      const refAlloc = parseMoneyToCents(a.refundedAmountPen);
      const netAlloc = grossAlloc - refAlloc;
      const netFee =
        parseMoneyToCents(a.doctorFeeAmountPen) - parseMoneyToCents(a.refundedDoctorFeePen);

      const entry = map.get(doc.id) ?? {
        doctorId: doc.id,
        shortCode: doc.shortCode,
        cmpNumber: doc.cmpNumber,
        fullName: `${doc.user.firstName} ${doc.user.lastName}`,
        allocationCount: 0,
        obligationIds: new Set<string>(),
        grossProducedCents: 0n,
        netProducedCents: 0n,
        netDoctorFeeCents: 0n,
        settledFeeCents: 0n,
        unsettledFeeCents: 0n,
      };
      entry.allocationCount += 1;
      if (a.appointmentServiceId) entry.obligationIds.add(a.appointmentServiceId);
      entry.grossProducedCents += grossAlloc;
      entry.netProducedCents += netAlloc;
      entry.netDoctorFeeCents += netFee;
      if (a.doctorSettlementId) {
        entry.settledFeeCents += netFee;
      } else {
        entry.unsettledFeeCents += netFee;
      }
      map.set(doc.id, entry);
    }

    const items = Array.from(map.values())
      .sort((a, b) => (b.netProducedCents > a.netProducedCents ? 1 : -1))
      .map((d) => ({
        doctorId: d.doctorId,
        shortCode: d.shortCode,
        cmpNumber: d.cmpNumber,
        doctorName: d.fullName,
        serviceCount: d.obligationIds.size || d.allocationCount,
        allocationCount: d.allocationCount,
        grossProducedPen: centsToMoneyString(d.grossProducedCents),
        netProducedPen: centsToMoneyString(d.netProducedCents),
        doctorFeePen: centsToMoneyString(d.netDoctorFeeCents),
        settledFeePen: centsToMoneyString(d.settledFeeCents),
        unsettledFeePen: centsToMoneyString(d.unsettledFeeCents),
      }));

    return {
      currency: 'PEN',
      filters: query,
      items,
    };
  }

  /**
   * 4. Servicios más utilizados
   */
  async getTopServicesReport(query: FinancialReportQueryDto) {
    const createdAt = limaRange(query);

    const obligations = await this.prisma.appointmentService.findMany({
      where: {
        obligationStatus: { not: 'CANCELLED' },
        ...(createdAt ? { createdAt } : {}),
        ...(query.doctorId ? { performingDoctorId: query.doctorId } : {}),
      },
      include: {
        service: {
          select: { id: true, code: true, name: true, serviceType: true },
        },
      },
    });

    const map = new Map<
      string,
      {
        serviceId: string;
        code: string;
        name: string;
        serviceType: string;
        usageCount: number;
        totalQuantity: number;
        billedCents: bigint;
        collectedCents: bigint;
      }
    >();

    for (const o of obligations) {
      const entry = map.get(o.service.id) ?? {
        serviceId: o.service.id,
        code: o.service.code,
        name: o.service.name,
        serviceType: o.service.serviceType,
        usageCount: 0,
        totalQuantity: 0,
        billedCents: 0n,
        collectedCents: 0n,
      };
      entry.usageCount += 1;
      entry.totalQuantity += o.quantity;
      entry.billedCents += parseMoneyToCents(o.subtotalPen);
      entry.collectedCents += parseMoneyToCents(o.paidAmountPen);
      map.set(o.service.id, entry);
    }

    const items = Array.from(map.values())
      .sort((a, b) =>
        b.totalQuantity !== a.totalQuantity
          ? b.totalQuantity - a.totalQuantity
          : b.collectedCents > a.collectedCents
            ? 1
            : -1,
      )
      .map((s) => ({
        serviceId: s.serviceId,
        code: s.code,
        name: s.name,
        serviceType: s.serviceType,
        usageCount: s.usageCount,
        totalQuantity: s.totalQuantity,
        billedAmountPen: centsToMoneyString(s.billedCents),
        collectedAmountPen: centsToMoneyString(s.collectedCents),
      }));

    return {
      currency: 'PEN',
      filters: query,
      items,
    };
  }

  /**
   * 5. Pagos pendientes (obligaciones PENDING o PARTIAL)
   */
  async getPendingPaymentsReport(query: FinancialReportQueryDto) {
    const createdAt = limaRange(query);

    const obligations = await this.prisma.appointmentService.findMany({
      where: {
        obligationStatus: { in: ['PENDING', 'PARTIAL'] },
        ...(createdAt ? { createdAt } : {}),
        ...(query.doctorId ? { performingDoctorId: query.doctorId } : {}),
      },
      include: {
        service: { select: { code: true, name: true } },
        patient: {
          select: { id: true, medicalRecordNumber: true, firstName: true, lastName: true },
        },
        performingDoctor: {
          select: {
            id: true,
            shortCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    let totalPendingCents = 0n;
    const items = obligations.map((o) => {
      const subtotal = parseMoneyToCents(o.subtotalPen);
      const paid = parseMoneyToCents(o.paidAmountPen);
      const pending = subtotal >= paid ? subtotal - paid : 0n;
      totalPendingCents += pending;
      return {
        obligationId: o.id,
        obligationCode: o.obligationCode,
        originType: o.originType,
        obligationStatus: o.obligationStatus,
        createdAt: o.createdAt.toISOString(),
        patient: o.patient
          ? {
              id: o.patient.id,
              medicalRecordNumber: o.patient.medicalRecordNumber,
              fullName: `${o.patient.firstName} ${o.patient.lastName}`,
            }
          : null,
        doctorName: o.performingDoctor
          ? `${o.performingDoctor.user.firstName} ${o.performingDoctor.user.lastName}`
          : null,
        serviceCode: o.service.code,
        serviceName: o.service.name,
        subtotalPen: o.subtotalPen.toFixed(2),
        paidAmountPen: o.paidAmountPen.toFixed(2),
        pendingAmountPen: centsToMoneyString(pending),
      };
    });

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        pendingCount: items.length,
        totalPendingPen: centsToMoneyString(totalPendingCents),
      },
      items,
    };
  }

  /**
   * 6. Cierres de caja
   */
  async getCashClosuresReport(query: FinancialReportQueryDto) {
    const openedAt = limaRange(query);

    const closures = await this.prisma.cashClosure.findMany({
      where: {
        ...(openedAt ? { openedAt } : {}),
        ...(query.userId ? { openedByUserId: query.userId } : {}),
        ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
      },
      include: {
        cashRegister: { select: { code: true, name: true } },
        openedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
        closedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
      },
      orderBy: { openedAt: 'desc' },
    });

    let totalExpectedCash = 0n;
    let totalNonCash = 0n;

    const items = closures.map((c) => {
      totalExpectedCash += parseMoneyToCents(c.expectedCashPen);
      totalNonCash += parseMoneyToCents(c.totalNonCashPen);
      return {
        id: c.id,
        closureNumber: c.closureNumber,
        status: c.status,
        cashRegisterCode: c.cashRegister.code,
        cashRegisterName: c.cashRegister.name,
        openedAt: c.openedAt.toISOString(),
        closedAt: c.closedAt?.toISOString() ?? null,
        openedByName: `${c.openedByUser.firstName} ${c.openedByUser.lastName}`,
        closedByName: c.closedByUser
          ? `${c.closedByUser.firstName} ${c.closedByUser.lastName}`
          : null,
        openingBalancePen: c.openingBalancePen.toFixed(2),
        expectedCashPen: c.expectedCashPen.toFixed(2),
        countedCashPen: c.countedCashPen?.toFixed(2) ?? null,
        differencePen: c.differencePen?.toFixed(2) ?? null,
        totalNonCashPen: c.totalNonCashPen.toFixed(2),
      };
    });

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        closureCount: items.length,
        totalExpectedCashPen: centsToMoneyString(totalExpectedCash),
        totalNonCashPen: centsToMoneyString(totalNonCash),
      },
      items,
    };
  }

  /**
   * 7. Diferencias de caja (faltantes y sobrantes en cierres cerrados)
   */
  async getCashDifferencesReport(query: FinancialReportQueryDto) {
    const openedAt = limaRange(query);

    const closures = await this.prisma.cashClosure.findMany({
      where: {
        status: { in: [CashClosureStatus.CLOSED, CashClosureStatus.AUDITED] },
        differencePen: { not: null },
        ...(openedAt ? { openedAt } : {}),
        ...(query.userId ? { closedByUserId: query.userId } : {}),
        ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
      },
      include: {
        cashRegister: { select: { code: true, name: true } },
        closedByUser: { select: { id: true, username: true, firstName: true, lastName: true } },
      },
      orderBy: { closedAt: 'desc' },
    });

    let totalShortageCents = 0n;
    let totalOverageCents = 0n;
    let netDifferenceCents = 0n;

    const items = closures
      .map((c) => {
        const diffCents = parseSignedMoneyToCents(c.differencePen ?? '0.00');
        return { closure: c, diffCents };
      })
      .filter((entry) => entry.diffCents !== 0n)
      .map(({ closure: c, diffCents }) => {
        netDifferenceCents += diffCents;
        if (diffCents < 0n) {
          totalShortageCents += -diffCents;
        } else {
          totalOverageCents += diffCents;
        }
        return {
          closureId: c.id,
          closureNumber: c.closureNumber,
          cashRegisterCode: c.cashRegister.code,
          closedAt: c.closedAt?.toISOString() ?? null,
          closedByName: c.closedByUser
            ? `${c.closedByUser.firstName} ${c.closedByUser.lastName}`
            : null,
          expectedCashPen: c.expectedCashPen.toFixed(2),
          countedCashPen: c.countedCashPen?.toFixed(2) ?? '0.00',
          differencePen: centsToMoneyString(diffCents),
          classification: diffCents < 0n ? 'FALTANTE' : 'SOBRANTE',
          notes: c.notes,
        };
      });

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        closuresWithDifferences: items.length,
        totalShortagePen: centsToMoneyString(totalShortageCents),
        totalOveragePen: centsToMoneyString(totalOverageCents),
        netDifferencePen: centsToMoneyString(netDifferenceCents),
      },
      items,
    };
  }

  /**
   * 8. Honorarios por liquidar
   */
  async getUnsettledFeesReport(query: FinancialReportQueryDto) {
    const paidAt = limaRange(query);

    const allocations = await this.prisma.paymentAllocation.findMany({
      where: {
        performingDoctorId: query.doctorId ? query.doctorId : { not: null },
        doctorSettlementId: null,
        payment: {
          status: { not: PaymentStatus.VOIDED },
          ...(paidAt ? { paidAt } : {}),
        },
      },
      include: {
        performingDoctor: {
          select: {
            id: true,
            shortCode: true,
            cmpNumber: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    const map = new Map<
      string,
      {
        doctorId: string;
        shortCode: string;
        cmpNumber: string;
        doctorName: string;
        allocationCount: number;
        netProducedCents: bigint;
        unsettledFeeCents: bigint;
      }
    >();

    let grandUnsettledFeeCents = 0n;

    for (const a of allocations) {
      if (!a.performingDoctor) continue;
      const netFee =
        parseMoneyToCents(a.doctorFeeAmountPen) - parseMoneyToCents(a.refundedDoctorFeePen);
      if (netFee <= 0n) continue;

      const netAlloc =
        parseMoneyToCents(a.allocatedAmountPen) - parseMoneyToCents(a.refundedAmountPen);
      grandUnsettledFeeCents += netFee;

      const doc = a.performingDoctor;
      const entry = map.get(doc.id) ?? {
        doctorId: doc.id,
        shortCode: doc.shortCode,
        cmpNumber: doc.cmpNumber,
        doctorName: `${doc.user.firstName} ${doc.user.lastName}`,
        allocationCount: 0,
        netProducedCents: 0n,
        unsettledFeeCents: 0n,
      };
      entry.allocationCount += 1;
      entry.netProducedCents += netAlloc;
      entry.unsettledFeeCents += netFee;
      map.set(doc.id, entry);
    }

    return {
      currency: 'PEN',
      filters: query,
      summary: {
        doctorCount: map.size,
        totalUnsettledFeesPen: centsToMoneyString(grandUnsettledFeeCents),
      },
      items: Array.from(map.values()).map((d) => ({
        doctorId: d.doctorId,
        shortCode: d.shortCode,
        cmpNumber: d.cmpNumber,
        doctorName: d.doctorName,
        allocationCount: d.allocationCount,
        netProducedPen: centsToMoneyString(d.netProducedCents),
        unsettledFeePen: centsToMoneyString(d.unsettledFeeCents),
      })),
    };
  }
}
