import type { ConfigService } from '@nestjs/config';
import {
  AuditOutcome,
  BillingMode,
  BiologicalSex,
  ExternalCpeStatus,
  IdentityDocumentType,
  PaymentStatus,
  ReceiptDocumentType,
  ServiceType,
  TaxAffectationType,
} from '@prisma/client';
import type { Request } from 'express';
import type { ApiEnv } from '@clinica/validations';
import type { AuthenticatedPrincipal } from '../../../common/security/authenticated-principal.interface';
import type { PrismaService } from '../../../core/database/prisma.service';
import type { ObjectStoragePort } from '../../../core/storage/object-storage.port';
import type { AuditService } from '../../audit/audit.service';
import type { IdentityLookupService } from '../../identity-lookup/identity-lookup.service';
import type { EmitElectronicDocumentInput } from '../billing-provider.interface';
import { ElectronicBillingService } from '../electronic-billing.service';
import { GreenterBillingProvider } from '../greenter.provider';
import {
  PromediconFacturalayaProvider,
  mapReceiptTypeToSunatCode,
  mapTaxAffectationToSunatCode,
} from '../promedicon-facturalaya.provider';

function makeBaseInput(overrides: Partial<EmitElectronicDocumentInput> = {}): EmitElectronicDocumentInput {
  return {
    paymentId: 'pay-1',
    paymentNumber: 'PAG-2026-0001',
    receiptType: ReceiptDocumentType.FACTURA,
    paidAt: new Date('2026-12-24T15:30:00.000Z'), // 10:30 AM Lima
    currency: 'PEN',
    discountPen: 0,
    orderNumber: 'CIT-2026-0001',
    observation: 'Consulta Medicina General',
    paymentMethodCode: 'CASH',
    payer: {
      documentType: null,
      documentNumber: '20604209987',
      name: 'EMPRESA DEMO S.A.C.',
      email: 'facturacion@demo.pe',
      address: 'AV. SOL 123 CUSCO',
      ubigeo: '080101',
      biologicalSex: BiologicalSex.MALE,
      birthDate: null,
      phone: '984000111',
    },
    items: [
      {
        serviceCode: 'CONS-MED',
        description: 'Consulta Médica Exonerada',
        serviceType: ServiceType.MEDICAL_CONSULTATION,
        taxAffectation: TaxAffectationType.EXONERATED,
        unitPriceWithIgv: 80,
        quantity: 1,
      },
      {
        serviceCode: 'FARM-REC',
        description: 'Medicamentos Farmacia',
        serviceType: ServiceType.ADMINISTRATIVE,
        taxAffectation: TaxAffectationType.TAXED_IGV,
        unitPriceWithIgv: 25.5,
        quantity: 2,
      },
    ],
    ...overrides,
  };
}

describe('PromediconFacturalayaProvider & ElectronicBillingService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('maps receipt types and tax affectations to exact SUNAT codes', () => {
    expect(mapReceiptTypeToSunatCode(ReceiptDocumentType.FACTURA)).toBe('01');
    expect(mapReceiptTypeToSunatCode(ReceiptDocumentType.BOLETA)).toBe('03');
    expect(mapReceiptTypeToSunatCode(ReceiptDocumentType.NOTA_VENTA)).toBe('77');

    expect(mapTaxAffectationToSunatCode(TaxAffectationType.TAXED_IGV)).toBe(10);
    expect(mapTaxAffectationToSunatCode(TaxAffectationType.EXONERATED)).toBe(20);
    expect(mapTaxAffectationToSunatCode(TaxAffectationType.UNAFFECTED)).toBe(30);
  });

  it('builds exact Promedicon JSON payload with ZZ/NIU units, DD/MM/YYYY Lima date and redacts token in sanitizedRequest', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          respuesta: 'ok',
          numero_completo: 'F010-000043',
          url_pdf_a4: 'https://promedicon.cash/pdf/F010-000043.pdf',
          url_xml: 'https://promedicon.cash/xml/F010-000043.xml',
          url_cdr: 'https://promedicon.cash/cdr/F010-000043.zip',
        }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new PromediconFacturalayaProvider({
      baseUrl: 'https://promedicon.cash/facturacionv9/api',
      token: 'SECRET_TOKEN_XYZ',
      env: 'prueba',
      branchId: 70,
      sellerUserId: 1,
      timeoutMs: 10000,
    });

    const result = await provider.emitSale(makeBaseInput());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://promedicon.cash/facturacionv9/api/procesar_venta');
    expect((calledInit.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer SECRET_TOKEN_XYZ',
    );

    const sentBody = JSON.parse(String(calledInit.body)) as Record<string, unknown>;
    const cabecera = sentBody['cabecera_comprobante'] as Record<string, unknown>;
    const cliente = sentBody['cliente'] as Record<string, unknown>;
    const detalle = sentBody['detalle'] as Array<Record<string, unknown>>;

    expect(cabecera['tipo_documento']).toBe('01');
    expect(cabecera['fecha_comprobante']).toBe('24/12/2026');
    expect(cabecera['idsucursal']).toBe(70);
    expect(cliente['tipo_docidentidad']).toBe(6);
    expect(cliente['numerodocumento']).toBe('20604209987');

    expect(detalle[0]?.['id_tipoafectacionigv']).toBe(20);
    expect(detalle[0]?.['idunidadmedida']).toBe('ZZ');
    expect(detalle[1]?.['id_tipoafectacionigv']).toBe(10);
    expect(detalle[1]?.['idunidadmedida']).toBe('NIU');

    // Sanitized request must NEVER leak the secret token
    const sanitizedContrib = result.sanitizedRequest['contribuyente'] as Record<string, unknown>;
    expect(sanitizedContrib['token_contribuyente']).toBe('[REDACTED]');
    expect(result.success).toBe(true);
    expect(result.status).toBe(ExternalCpeStatus.ACCEPTED);
    expect(result.externalSeriesNumber).toBe('F010-000043');
  });

  it('calls procesar_nota_venta with tipo_documento 77 and descuento_porcentaje 0', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ respuesta: 'ok', numero_completo: 'NV01-000010' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new PromediconFacturalayaProvider({
      baseUrl: 'https://promedicon.cash/facturacionv9/api',
      token: 'SECRET_TOKEN_XYZ',
      env: 'prueba',
      branchId: 70,
      sellerUserId: 1,
      timeoutMs: 10000,
    });

    const res = await provider.emitNotaVenta(
      makeBaseInput({
        receiptType: ReceiptDocumentType.NOTA_VENTA,
        payer: {
          documentType: IdentityDocumentType.DNI,
          documentNumber: '44359645',
          name: 'JUAN QUISPE',
          email: null,
          address: null,
          ubigeo: null,
          biologicalSex: null,
          birthDate: null,
          phone: null,
        },
      }),
    );

    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://promedicon.cash/facturacionv9/api/procesar_nota_venta');
    const sentBody = JSON.parse(String(calledInit.body)) as Record<string, unknown>;
    const cabecera = sentBody['cabecera_comprobante'] as Record<string, unknown>;
    expect(cabecera['tipo_documento']).toBe('77');
    expect(cabecera['descuento_porcentaje']).toBe(0);
    expect(res.success).toBe(true);
  });

  it('returns ERROR gracefully on network timeout without throwing', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('The operation was aborted due to timeout')) as unknown as typeof fetch;

    const provider = new PromediconFacturalayaProvider({
      baseUrl: 'https://promedicon.cash/facturacionv9/api',
      token: 'SECRET_TOKEN_XYZ',
      env: 'prueba',
      branchId: 70,
      sellerUserId: 1,
      timeoutMs: 100,
    });

    const result = await provider.emitSale(makeBaseInput());
    expect(result.success).toBe(false);
    expect(result.status).toBe(ExternalCpeStatus.ERROR);
    expect(result.errorMessage).toContain('timeout');
  });

  it('skips safely when ELECTRONIC_BILLING_ENABLED=false and never exposes tokens in status', async () => {
    const paymentFindUnique = jest.fn().mockResolvedValue({
      id: 'pay-1',
      paymentNumber: 'PAG-001',
      receiptType: ReceiptDocumentType.BOLETA,
      status: PaymentStatus.COMPLETED,
      billingMode: BillingMode.INTERNAL,
      externalCpeStatus: ExternalCpeStatus.NOT_APPLICABLE,
      patient: { identifiers: [] },
      paymentMethod: { code: 'CASH', name: 'Efectivo' },
      allocations: [],
    });

    const prisma = {
      payment: { findUnique: paymentFindUnique, update: jest.fn() },
    } as unknown as PrismaService;

    const configValues: Record<string, unknown> = {
      ELECTRONIC_BILLING_ENABLED: false,
      ELECTRONIC_BILLING_PROVIDER: 'promedicon',
      ELECTRONIC_BILLING_ENV: 'prueba',
      ELECTRONIC_BILLING_SEND_NOTA_VENTA: false,
      PROMEDICON_API_BASE_URL: 'https://promedicon.cash/facturacionv9/api',
      PROMEDICON_API_TOKEN: 'SUPER_SECRET_DO_NOT_LEAK',
      PROMEDICON_BRANCH_ID: 70,
      PROMEDICON_SELLER_USER_ID: 1,
      ELECTRONIC_BILLING_TIMEOUT_MS: 15000,
    };
    const configService = {
      get: (k: string) => configValues[k],
    } as unknown as ConfigService<ApiEnv, true>;

    const storage = { putDocument: jest.fn() } as unknown as ObjectStoragePort;
    const audit = { record: jest.fn() } as unknown as AuditService;
    const lookupService = {
      getDiagnosticStatus: jest.fn().mockReturnValue({
        enabled: true,
        configured: false,
        provider: 'apisnetpe',
        timeoutMs: 6000,
        missingVariables: ['IDENTITY_LOOKUP_API_TOKEN'],
      }),
    } as unknown as IdentityLookupService;

    const service = new ElectronicBillingService(
      prisma,
      configService,
      storage,
      audit,
      lookupService,
    );

    const status = service.getDiagnosticStatus();
    expect(JSON.stringify(status)).not.toContain('SUPER_SECRET_DO_NOT_LEAK');
    expect(status.electronicBilling.enabled).toBe(false);

    const actor = { userId: 'u-1', sessionId: 's-1' } as AuthenticatedPrincipal;
    const emitResult = await service.emitForPayment('pay-1', actor, {} as Request);
    expect(emitResult.emitted).toBe(false);
    expect(emitResult.skippedReason).toBe('DISABLED');
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('persists ERROR and records ELECTRONIC_INVOICE_FAILED when provider fails on enabled payment', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;

    const paymentUpdate = jest.fn().mockResolvedValue({});
    const auditRecord = jest.fn().mockResolvedValue({});

    const prisma = {
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'pay-2',
          paymentNumber: 'PAG-002',
          receiptType: ReceiptDocumentType.BOLETA,
          paidAt: new Date('2026-12-24T15:00:00.000Z'),
          currency: 'PEN',
          discountPen: 0,
          notes: null,
          status: PaymentStatus.COMPLETED,
          billingMode: BillingMode.INTERNAL,
          externalCpeStatus: ExternalCpeStatus.NOT_APPLICABLE,
          payerDocumentType: IdentityDocumentType.DNI,
          payerDocumentNumber: '44359645',
          payerName: 'JUAN QUISPE',
          payerAddress: null,
          payerEmail: null,
          patient: {
            firstName: 'JUAN',
            lastName: 'QUISPE',
            secondLastName: null,
            email: null,
            addressLine: null,
            ubigeoCode: null,
            biologicalSex: BiologicalSex.MALE,
            birthDate: new Date('1990-01-01T00:00:00.000Z'),
            phone: null,
            identifiers: [],
          },
          paymentMethod: { code: 'CASH', name: 'Efectivo' },
          allocations: [
            {
              quantity: 1,
              allocatedAmountPen: 80,
              service: {
                code: 'CONS-MED',
                name: 'Consulta General',
                serviceType: ServiceType.MEDICAL_CONSULTATION,
                taxAffectation: TaxAffectationType.EXONERATED,
              },
              appointmentService: null,
            },
          ],
        }),
        update: paymentUpdate,
      },
    } as unknown as PrismaService;

    const configValues: Record<string, unknown> = {
      ELECTRONIC_BILLING_ENABLED: true,
      ELECTRONIC_BILLING_PROVIDER: 'promedicon',
      ELECTRONIC_BILLING_ENV: 'prueba',
      ELECTRONIC_BILLING_SEND_NOTA_VENTA: false,
      PROMEDICON_API_BASE_URL: 'https://promedicon.cash/facturacionv9/api',
      PROMEDICON_API_TOKEN: 'TEST_TOKEN',
      PROMEDICON_BRANCH_ID: 70,
      PROMEDICON_SELLER_USER_ID: 1,
      ELECTRONIC_BILLING_TIMEOUT_MS: 5000,
    };
    const configService = {
      get: (k: string) => configValues[k],
    } as unknown as ConfigService<ApiEnv, true>;

    const service = new ElectronicBillingService(
      prisma,
      configService,
      { putDocument: jest.fn() } as unknown as ObjectStoragePort,
      { record: auditRecord } as unknown as AuditService,
      { getDiagnosticStatus: jest.fn() } as unknown as IdentityLookupService,
    );

    const actor = { userId: 'u-1', sessionId: 's-1' } as AuthenticatedPrincipal;
    const res = await service.emitForPayment('pay-2', actor, {} as Request);

    expect(res.emitted).toBe(false);
    expect(res.result?.status).toBe(ExternalCpeStatus.ERROR);
    expect(paymentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pay-2' },
        data: expect.objectContaining({
          billingMode: BillingMode.ELECTRONIC,
          externalCpeStatus: ExternalCpeStatus.ERROR,
        }),
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ELECTRONIC_INVOICE_FAILED',
        outcome: AuditOutcome.FAILURE,
      }),
    );
  });

  it('GreenterBillingProvider builds UBL 2.1 payload with exact IGV/exonerated breakdown and captures base64 XML/CDR', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          xml: Buffer.from('<Invoice/>').toString('base64'),
          sunatResponse: {
            success: true,
            cdrZip: Buffer.from('PK_CDR_MOCK').toString('base64'),
            cdrResponse: { code: '0', description: 'La Factura ha sido aceptada' },
          },
        }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new GreenterBillingProvider({
      baseUrl: 'http://sunat-greenter:8000/api',
      token: 'LOCAL_GREENTER_TOKEN',
      env: 'prueba',
      timeoutMs: 10000,
      company: {
        ruc: '20604209987',
        razonSocial: 'CENTRO MEDICO CUSCO S.A.C.',
        nombreComercial: 'Centro Médico Cusco',
        direccion: 'AV. LA CULTURA 1000',
        ubigeo: '080101',
      },
    });

    const result = await provider.emitSale(
      makeBaseInput({
        receiptType: ReceiptDocumentType.FACTURA,
        receiptSeries: 'F001',
        receiptCorrelative: 15,
      }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('http://sunat-greenter:8000/api/invoice/send');
    expect((calledInit.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer LOCAL_GREENTER_TOKEN',
    );

    const body = JSON.parse(String(calledInit.body)) as Record<string, unknown>;
    expect(body['ublVersion']).toBe('2.1');
    expect(body['tipoDoc']).toBe('01');
    expect(body['serie']).toBe('F001');
    expect(body['correlativo']).toBe('15');
    // Item 1: 80.00 exonerado; Item 2: 2 * 25.50 = 51.00 gravado (base 43.22 + IGV 7.78)
    expect(body['mtoOperExoneradas']).toBe(80);
    expect(body['mtoOperGravadas']).toBe(43.22);
    expect(body['mtoIGV']).toBe(7.78);
    expect(body['mtoImpVenta']).toBe(131);

    expect(result.success).toBe(true);
    expect(result.status).toBe(ExternalCpeStatus.ACCEPTED);
    expect(result.externalSeriesNumber).toBe('F001-000015');
    expect(result.xmlBase64).toBeTruthy();
    expect(result.cdrZipBase64).toBeTruthy();
  });
});
