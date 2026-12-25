import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuditOutcome,
  BillingMode,
  ExternalCpeStatus,
  PaymentStatus,
  ReceiptDocumentType,
  type Prisma,
} from '@prisma/client';
import type { Request } from 'express';
import type { ApiEnv } from '@clinica/validations';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { ObjectStoragePort } from '../../core/storage/object-storage.port';
import { AuditService } from '../audit/audit.service';
import { IdentityLookupService } from '../identity-lookup/identity-lookup.service';
import type {
  BillingProvider,
  ElectronicBillingResult,
  EmitElectronicDocumentInput,
} from './billing-provider.interface';
import { GreenterBillingProvider, type GreenterEmitterCompany } from './greenter.provider';
import { PromediconFacturalayaProvider } from './promedicon-facturalaya.provider';

export interface BillingDiagnosticStatus {
  identityLookup: ReturnType<IdentityLookupService['getDiagnosticStatus']>;
  electronicBilling: {
    enabled: boolean;
    configured: boolean;
    provider: string;
    environment: 'prueba' | 'produccion';
    sendNotaVenta: boolean;
    branchId: number;
    sellerUserId: number;
    baseUrl: string;
    missingVariables: string[];
  };
}

@Injectable()
export class ElectronicBillingService {
  private readonly logger = new Logger(ElectronicBillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<ApiEnv, true>,
    private readonly storage: ObjectStoragePort,
    private readonly auditService: AuditService,
    private readonly identityLookupService: IdentityLookupService,
  ) {}

  getDiagnosticStatus(): BillingDiagnosticStatus {
    const enabled = this.configService.get('ELECTRONIC_BILLING_ENABLED', { infer: true });
    const provider = this.configService.get('ELECTRONIC_BILLING_PROVIDER', { infer: true });
    const environment = this.configService.get('ELECTRONIC_BILLING_ENV', { infer: true });
    const sendNotaVenta = this.configService.get('ELECTRONIC_BILLING_SEND_NOTA_VENTA', {
      infer: true,
    });
    const isGreenter = provider === 'greenter';
    const baseUrl = (
      isGreenter
        ? (this.configService.get('GREENTER_API_BASE_URL', { infer: true }) ?? '')
        : (this.configService.get('PROMEDICON_API_BASE_URL', { infer: true }) ?? '')
    ).trim();
    const token = (
      isGreenter
        ? (this.configService.get('GREENTER_API_TOKEN', { infer: true }) ?? '')
        : (this.configService.get('PROMEDICON_API_TOKEN', { infer: true }) ?? '')
    ).trim();
    const branchId = this.configService.get('PROMEDICON_BRANCH_ID', { infer: true });
    const sellerUserId = this.configService.get('PROMEDICON_SELLER_USER_ID', { infer: true });

    const missingVariables: string[] = [];
    if (!enabled) {
      missingVariables.push('ELECTRONIC_BILLING_ENABLED=true');
    }
    if (isGreenter) {
      if (!baseUrl) missingVariables.push('GREENTER_API_BASE_URL');
      if (!token) missingVariables.push('GREENTER_API_TOKEN');
    } else {
      if (!token) missingVariables.push('PROMEDICON_API_TOKEN');
      if (!baseUrl) missingVariables.push('PROMEDICON_API_BASE_URL');
    }

    return {
      identityLookup: this.identityLookupService.getDiagnosticStatus(),
      electronicBilling: {
        enabled,
        configured: enabled && Boolean(token) && Boolean(baseUrl),
        provider,
        environment,
        sendNotaVenta,
        branchId,
        sellerUserId,
        baseUrl,
        missingVariables,
      },
    };
  }

  shouldEmitForReceiptType(receiptType: ReceiptDocumentType): boolean {
    const status = this.getDiagnosticStatus().electronicBilling;
    if (!status.enabled) {
      return false;
    }
    if (receiptType === ReceiptDocumentType.NOTA_VENTA) {
      return status.sendNotaVenta;
    }
    return (
      receiptType === ReceiptDocumentType.FACTURA || receiptType === ReceiptDocumentType.BOLETA
    );
  }

  private async loadEmitterCompany(): Promise<GreenterEmitterCompany> {
    const rows = await this.prisma.systemMetadata.findMany({
      where: {
        key: {
          in: [
            'clinic_ruc',
            'clinic_legal_name',
            'clinic_trade_name',
            'clinic_name',
            'clinic_address',
            'clinic_ubigeo',
          ],
        },
      },
    });
    const map = new Map(rows.map((r) => [r.key, r.value.trim()]));
    const ruc =
      map.get('clinic_ruc') ||
      (this.configService.get('GREENTER_EMITTER_RUC', { infer: true }) ?? '').trim();
    const razonSocial =
      map.get('clinic_legal_name') ||
      map.get('clinic_name') ||
      (this.configService.get('GREENTER_EMITTER_RAZON_SOCIAL', { infer: true }) ?? '').trim() ||
      'CENTRO MEDICO CUSCO';
    const nombreComercial = map.get('clinic_trade_name') || map.get('clinic_name') || razonSocial;
    const direccion =
      map.get('clinic_address') ||
      (this.configService.get('GREENTER_EMITTER_DIRECCION', { infer: true }) ?? '').trim() ||
      'CUSCO';
    const ubigeo =
      map.get('clinic_ubigeo') ||
      (this.configService.get('GREENTER_EMITTER_UBIGEO', { infer: true }) ?? '').trim() ||
      '080101';

    return { ruc, razonSocial, nombreComercial, direccion, ubigeo };
  }

  protected async buildProvider(): Promise<BillingProvider> {
    const provider = this.configService.get('ELECTRONIC_BILLING_PROVIDER', { infer: true });
    const env = this.configService.get('ELECTRONIC_BILLING_ENV', { infer: true });
    const timeoutMs = this.configService.get('ELECTRONIC_BILLING_TIMEOUT_MS', { infer: true });

    if (provider === 'greenter') {
      const baseUrl = (
        this.configService.get('GREENTER_API_BASE_URL', { infer: true }) ??
        'http://sunat-greenter:8000/api'
      ).trim();
      const token = (this.configService.get('GREENTER_API_TOKEN', { infer: true }) ?? '').trim();
      const company = await this.loadEmitterCompany();
      return new GreenterBillingProvider({
        baseUrl,
        token,
        env,
        timeoutMs,
        company,
      });
    }

    const baseUrl = (
      this.configService.get('PROMEDICON_API_BASE_URL', { infer: true }) ??
      'https://promedicon.cash/facturacionv9/api'
    ).trim();
    const token = (this.configService.get('PROMEDICON_API_TOKEN', { infer: true }) ?? '').trim();
    const branchId = this.configService.get('PROMEDICON_BRANCH_ID', { infer: true });
    const sellerUserId = this.configService.get('PROMEDICON_SELLER_USER_ID', { infer: true });

    return new PromediconFacturalayaProvider({
      baseUrl,
      token,
      env,
      branchId,
      sellerUserId,
      timeoutMs,
    });
  }

  private async archiveBase64ToMinio(
    base64Data: string | null | undefined,
    paymentId: string,
    suffix: 'pdf' | 'xml' | 'cdr',
    mimeType: string,
  ): Promise<string | null> {
    if (!base64Data) return null;
    try {
      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.byteLength === 0) return null;
      const now = new Date();
      const yyyy = String(now.getUTCFullYear());
      const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
      const ext = suffix === 'cdr' ? 'zip' : suffix;
      const objectKey = `electronic-billing/${yyyy}/${mm}/${paymentId}/${suffix}.${ext}`;
      await this.storage.putDocument({ objectKey, buffer, mimeType });
      return objectKey;
    } catch (error) {
      this.logger.warn(
        `No se pudo archivar ${suffix.toUpperCase()} base64 del pago ${paymentId} en MinIO: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private async archiveArtifactToMinio(
    url: string | null,
    paymentId: string,
    suffix: 'pdf' | 'xml' | 'cdr',
    mimeType: string,
  ): Promise<string | null> {
    if (!url) return null;
    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return null;
      const arrayBuf = await response.arrayBuffer();
      if (arrayBuf.byteLength === 0) return null;

      const now = new Date();
      const yyyy = String(now.getUTCFullYear());
      const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
      const ext = suffix === 'cdr' ? 'zip' : suffix;
      const objectKey = `electronic-billing/${yyyy}/${mm}/${paymentId}/${suffix}.${ext}`;

      await this.storage.putDocument({
        objectKey,
        buffer: Buffer.from(arrayBuf),
        mimeType,
      });
      return objectKey;
    } catch (error) {
      this.logger.warn(
        `No se pudo archivar ${suffix.toUpperCase()} del pago ${paymentId} en MinIO: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  async emitForPayment(
    paymentId: string,
    actor: AuthenticatedPrincipal,
    request: Request,
    options: { isRetry?: boolean } = {},
  ): Promise<{ emitted: boolean; skippedReason?: string; result?: ElectronicBillingResult }> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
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
        paymentMethod: { select: { code: true, name: true } },
        allocations: {
          include: {
            service: true,
            appointmentService: {
              include: {
                appointment: {
                  select: {
                    appointmentCode: true,
                    specialty: { select: { name: true } },
                    doctor: { select: { user: { select: { firstName: true, lastName: true } } } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'El pago indicado no existe.',
      });
    }

    if (
      payment.externalCpeStatus === ExternalCpeStatus.ACCEPTED ||
      payment.externalCpeStatus === ExternalCpeStatus.SENT
    ) {
      if (options.isRetry) {
        throw new ConflictException({
          code: 'ELECTRONIC_BILLING_ALREADY_SENT',
          message: `El pago ${payment.paymentNumber} ya tiene comprobante electrónico emitido (${payment.externalSeriesNumber ?? payment.externalCpeStatus}).`,
        });
      }
      return { emitted: false, skippedReason: 'ALREADY_SENT' };
    }

    if (payment.status === PaymentStatus.VOIDED) {
      if (options.isRetry) {
        throw new ConflictException({
          code: 'PAYMENT_VOIDED',
          message: 'No se puede emitir comprobante electrónico para un pago anulado.',
        });
      }
      return { emitted: false, skippedReason: 'PAYMENT_VOIDED' };
    }

    if (!this.shouldEmitForReceiptType(payment.receiptType)) {
      if (options.isRetry) {
        throw new ServiceUnavailableException({
          code: 'ELECTRONIC_BILLING_DISABLED',
          message:
            'La facturación electrónica está desactivada o no aplica a este tipo de comprobante.',
        });
      }
      return { emitted: false, skippedReason: 'DISABLED' };
    }

    const diag = this.getDiagnosticStatus().electronicBilling;
    if (!diag.configured) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          billingMode: BillingMode.ELECTRONIC,
          externalProvider: diag.provider,
          externalCpeStatus: ExternalCpeStatus.PENDING,
          externalErrorMessage: `Faltan credenciales: ${diag.missingVariables.join(', ')}`,
        },
      });
      if (options.isRetry) {
        throw new ServiceUnavailableException({
          code: 'ELECTRONIC_BILLING_NOT_CONFIGURED',
          message: `Facturación electrónica pendiente de credenciales (${diag.missingVariables.join(', ')}).`,
        });
      }
      return { emitted: false, skippedReason: 'NOT_CONFIGURED' };
    }

    const primaryIdentifier = payment.patient.identifiers[0] ?? null;
    const patientFullName = [
      payment.patient.firstName,
      payment.patient.lastName,
      payment.patient.secondLastName,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    const firstAppointment = payment.allocations[0]?.appointmentService?.appointment ?? null;
    const observationParts: string[] = [];
    if (firstAppointment?.appointmentCode) {
      observationParts.push(`Atención ${firstAppointment.appointmentCode}`);
    }
    if (firstAppointment?.specialty?.name) {
      observationParts.push(firstAppointment.specialty.name);
    }
    if (firstAppointment?.doctor?.user) {
      observationParts.push(
        `Dr(a). ${firstAppointment.doctor.user.firstName} ${firstAppointment.doctor.user.lastName}`,
      );
    }
    if (payment.notes) {
      observationParts.push(payment.notes);
    }

    const input: EmitElectronicDocumentInput = {
      paymentId: payment.id,
      paymentNumber: payment.paymentNumber,
      receiptType: payment.receiptType,
      receiptSeries: payment.receiptSeries,
      receiptCorrelative: payment.receiptCorrelative,
      paidAt: payment.paidAt,
      currency: payment.currency || 'PEN',
      discountPen: Number(payment.discountPen),
      orderNumber: firstAppointment?.appointmentCode ?? payment.paymentNumber,
      observation: observationParts.join(' · ') || `Pago ${payment.paymentNumber}`,
      paymentMethodCode: payment.paymentMethod.code,
      payer: {
        documentType: payment.payerDocumentType ?? primaryIdentifier?.identifierType ?? null,
        documentNumber: payment.payerDocumentNumber ?? primaryIdentifier?.identifierNumber ?? null,
        name: payment.payerName?.trim() || patientFullName,
        email: payment.payerEmail ?? payment.patient.email ?? null,
        address: payment.payerAddress ?? payment.patient.addressLine ?? null,
        ubigeo: payment.patient.ubigeoCode ?? null,
        biologicalSex: payment.patient.biologicalSex,
        birthDate: payment.patient.birthDate,
        phone: payment.patient.phone ?? null,
      },
      items: payment.allocations.map((alloc) => {
        const qty = Math.max(1, alloc.quantity || 1);
        const totalLine = Number(alloc.allocatedAmountPen);
        return {
          serviceCode: alloc.service.code,
          description: alloc.service.name,
          serviceType: alloc.service.serviceType,
          taxAffectation: alloc.service.taxAffectation,
          unitPriceWithIgv: totalLine / qty,
          quantity: qty,
        };
      }),
    };

    const provider = await this.buildProvider();
    const result =
      payment.receiptType === ReceiptDocumentType.NOTA_VENTA
        ? await provider.emitNotaVenta(input)
        : await provider.emitSale(input);

    // Best-effort MinIO archival (soporta base64 directo de Greenter y URLs de PSE)
    let minioPdfKey: string | null = null;
    let minioXmlKey: string | null = null;
    let minioCdrKey: string | null = null;
    if (result.success) {
      [minioPdfKey, minioXmlKey, minioCdrKey] = await Promise.all([
        result.pdfBase64
          ? this.archiveBase64ToMinio(result.pdfBase64, payment.id, 'pdf', 'application/pdf')
          : this.archiveArtifactToMinio(
              result.sunatPdfUrl ?? result.sunatTicketPdfUrl,
              payment.id,
              'pdf',
              'application/pdf',
            ),
        result.xmlBase64
          ? this.archiveBase64ToMinio(result.xmlBase64, payment.id, 'xml', 'application/xml')
          : this.archiveArtifactToMinio(result.sunatXmlUrl, payment.id, 'xml', 'application/xml'),
        result.cdrZipBase64
          ? this.archiveBase64ToMinio(result.cdrZipBase64, payment.id, 'cdr', 'application/zip')
          : this.archiveArtifactToMinio(result.sunatCdrUrl, payment.id, 'cdr', 'application/zip'),
      ]);
    }

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        billingMode: BillingMode.ELECTRONIC,
        externalProvider: result.provider,
        externalCpeStatus: result.status,
        externalSeriesNumber: result.externalSeriesNumber,
        sunatPdfUrl: result.sunatPdfUrl,
        sunatTicketPdfUrl: result.sunatTicketPdfUrl,
        sunatXmlUrl: result.sunatXmlUrl,
        sunatCdrUrl: result.sunatCdrUrl,
        ...(minioPdfKey ? { minioPdfKey } : {}),
        ...(minioXmlKey ? { minioXmlKey } : {}),
        ...(minioCdrKey ? { minioCdrKey } : {}),
        externalRequestJson: result.sanitizedRequest as Prisma.InputJsonValue,
        externalResponseJson: (result.rawResponse ?? {}) as Prisma.InputJsonValue,
        externalErrorMessage: result.errorMessage,
        externalSentAt: new Date(),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: result.success ? 'ELECTRONIC_INVOICE_SENT' : 'ELECTRONIC_INVOICE_FAILED',
      entityName: 'Payment',
      entityId: payment.id,
      outcome: result.success ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE,
      request,
      newValues: {
        paymentNumber: payment.paymentNumber,
        provider: result.provider,
        status: result.status,
        externalSeriesNumber: result.externalSeriesNumber,
        errorMessage: result.errorMessage,
        isRetry: Boolean(options.isRetry),
      },
    });

    return { emitted: result.success, result };
  }

  async voidElectronicPayment(
    paymentId: string,
    reason: string,
    actor: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        paymentNumber: true,
        receiptType: true,
        billingMode: true,
        externalCpeStatus: true,
        externalSeriesNumber: true,
      },
    });

    if (
      !payment ||
      payment.billingMode !== BillingMode.ELECTRONIC ||
      !payment.externalSeriesNumber ||
      (payment.externalCpeStatus !== ExternalCpeStatus.ACCEPTED &&
        payment.externalCpeStatus !== ExternalCpeStatus.SENT)
    ) {
      return;
    }

    const diag = this.getDiagnosticStatus().electronicBilling;
    if (!diag.configured) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          externalErrorMessage:
            'Pago anulado localmente. Regularizar Comunicación de Baja / Nota de Crédito en SUNAT.',
        },
      });
      return;
    }

    const provider = await this.buildProvider();
    const voidResult = await provider.voidDocument({
      paymentId: payment.id,
      receiptType: payment.receiptType,
      externalSeriesNumber: payment.externalSeriesNumber,
      reason,
      voidedAt: new Date(),
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        externalCpeStatus: voidResult.success ? ExternalCpeStatus.VOIDED : payment.externalCpeStatus,
        externalErrorMessage: voidResult.success
          ? null
          : `Anulación local OK; baja SUNAT pendiente: ${voidResult.errorMessage ?? 'error externo'}`,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: voidResult.success ? 'ELECTRONIC_INVOICE_VOIDED' : 'ELECTRONIC_INVOICE_VOID_FAILED',
      entityName: 'Payment',
      entityId: payment.id,
      outcome: voidResult.success ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE,
      request,
      newValues: {
        paymentNumber: payment.paymentNumber,
        externalSeriesNumber: payment.externalSeriesNumber,
        reason,
        errorMessage: voidResult.errorMessage,
      },
    });
  }
}
