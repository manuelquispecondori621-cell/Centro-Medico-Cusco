import {
  BiologicalSex,
  ExternalCpeStatus,
  IdentityDocumentType,
  ReceiptDocumentType,
  ServiceType,
  TaxAffectationType,
} from '@prisma/client';
import type {
  BillingProvider,
  ElectronicBillingLineItem,
  ElectronicBillingResult,
  ElectronicVoidResult,
  EmitCreditNoteInput,
  EmitElectronicDocumentInput,
  VoidElectronicDocumentInput,
} from './billing-provider.interface';

export interface PromediconProviderConfig {
  baseUrl: string;
  token: string;
  env: 'prueba' | 'produccion';
  branchId: number;
  sellerUserId: number;
  timeoutMs: number;
}

export function formatDateLimaDMY(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}/${month}/${year}`;
}

export function mapReceiptTypeToSunatCode(receiptType: ReceiptDocumentType): '01' | '03' | '77' {
  switch (receiptType) {
    case ReceiptDocumentType.FACTURA:
      return '01';
    case ReceiptDocumentType.BOLETA:
      return '03';
    case ReceiptDocumentType.NOTA_VENTA:
    default:
      return '77';
  }
}

export function mapTaxAffectationToSunatCode(taxAffectation: TaxAffectationType): 10 | 20 | 30 {
  switch (taxAffectation) {
    case TaxAffectationType.EXONERATED:
      return 20;
    case TaxAffectationType.UNAFFECTED:
      return 30;
    case TaxAffectationType.TAXED_IGV:
    default:
      return 10;
  }
}

export function mapUnitMeasureCode(item: ElectronicBillingLineItem): 'NIU' | 'ZZ' {
  const upperCode = item.serviceCode.toUpperCase();
  const lowerName = item.description.toLowerCase();
  const isPhysicalProduct =
    upperCode.startsWith('FARM') ||
    upperCode.startsWith('MED-') ||
    upperCode.startsWith('PROD') ||
    lowerName.includes('farmacia') ||
    lowerName.includes('medicamento') ||
    lowerName.includes('insumo');

  if (isPhysicalProduct) {
    return 'NIU';
  }

  if (
    item.serviceType === ServiceType.MEDICAL_CONSULTATION ||
    item.serviceType === ServiceType.PROCEDURE ||
    item.serviceType === ServiceType.LABORATORY ||
    item.serviceType === ServiceType.IMAGING ||
    item.serviceType === ServiceType.ANCILLARY_OTHER ||
    item.serviceType === ServiceType.ADMINISTRATIVE
  ) {
    return 'ZZ';
  }

  return 'ZZ';
}

export function mapPayerDocumentInfo(
  receiptType: ReceiptDocumentType,
  docType: IdentityDocumentType | null,
  docNumber: string | null,
): { tipoDocIdentidad: 0 | 1 | 4 | 6; numeroDocumento: string } {
  const cleanDoc = (docNumber ?? '').trim();

  if (receiptType === ReceiptDocumentType.FACTURA) {
    return { tipoDocIdentidad: 6, numeroDocumento: cleanDoc };
  }

  if (cleanDoc.length === 11 && /^(10|15|17|20)\d{9}$/.test(cleanDoc)) {
    return { tipoDocIdentidad: 6, numeroDocumento: cleanDoc };
  }

  if (
    (docType === IdentityDocumentType.DNI || (!docType && /^\d{8}$/.test(cleanDoc))) &&
    /^\d{8}$/.test(cleanDoc)
  ) {
    return { tipoDocIdentidad: 1, numeroDocumento: cleanDoc };
  }

  if (docType === IdentityDocumentType.CARNET_EXTRANJERIA && cleanDoc.length > 0) {
    return { tipoDocIdentidad: 4, numeroDocumento: cleanDoc };
  }

  return {
    tipoDocIdentidad: 0,
    numeroDocumento: cleanDoc.length > 0 ? cleanDoc : '00000000',
  };
}

function mapSexForPromedicon(sex: BiologicalSex | null): string {
  if (sex === BiologicalSex.MALE) return 'M';
  if (sex === BiologicalSex.FEMALE) return 'F';
  return '';
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
  const contribuyente = cloned['contribuyente'];
  if (contribuyente && typeof contribuyente === 'object' && !Array.isArray(contribuyente)) {
    (contribuyente as Record<string, unknown>)['token_contribuyente'] = '[REDACTED]';
  }
  return cloned;
}

function pickFirstString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export class PromediconFacturalayaProvider implements BillingProvider {
  readonly providerName = 'promedicon_facturalaya';

  constructor(private readonly config: PromediconProviderConfig) {}

  buildSalePayload(input: EmitElectronicDocumentInput): Record<string, unknown> {
    const tipoDocumento = mapReceiptTypeToSunatCode(input.receiptType);
    const { tipoDocIdentidad, numeroDocumento } = mapPayerDocumentInfo(
      input.receiptType,
      input.payer.documentType,
      input.payer.documentNumber,
    );

    const cabecera: Record<string, unknown> = {
      tipo_documento: tipoDocumento,
      moneda: input.currency || 'PEN',
      idsucursal: this.config.branchId,
      id_condicionpago: '',
      fecha_comprobante: formatDateLimaDMY(input.paidAt),
      nro_placa: '',
      nro_orden: input.orderNumber || input.paymentNumber,
      guia_remision: '',
      descuento_monto: roundMoney(input.discountPen),
      observacion: input.observation,
    };

    if (input.receiptType === ReceiptDocumentType.NOTA_VENTA) {
      cabecera['descuento_porcentaje'] = 0;
    }

    return {
      contribuyente: {
        token_contribuyente: this.config.token,
        id_usuario_vendedor: this.config.sellerUserId,
        tipo_proceso: this.config.env,
        tipo_envio: 'inmediato',
      },
      cliente: {
        tipo_docidentidad: tipoDocIdentidad,
        numerodocumento: numeroDocumento,
        nombre: input.payer.name || 'CLIENTE VARIOS',
        email: input.payer.email ?? '',
        direccion: input.payer.address ?? '',
        ubigeo: input.payer.ubigeo ?? '',
        sexo: mapSexForPromedicon(input.payer.biologicalSex),
        fecha_nac: input.payer.birthDate ? formatDateLimaDMY(input.payer.birthDate) : '',
        celular: input.payer.phone ?? '',
      },
      cabecera_comprobante: cabecera,
      detalle: input.items.map((item) => ({
        idproducto: 0,
        codigo: item.serviceCode,
        afecto_icbper: 'no',
        id_tipoafectacionigv: mapTaxAffectationToSunatCode(item.taxAffectation),
        descripcion: item.description,
        idunidadmedida: mapUnitMeasureCode(item),
        precio_venta: roundMoney(item.unitPriceWithIgv),
        cantidad: item.quantity,
      })),
    };
  }

  private buildUrl(endpointPath: string): string {
    const base = this.config.baseUrl.replace(/\/+$/, '');
    const path = endpointPath.replace(/^\/+/, '');
    return `${base}/${path}`;
  }

  private async postJson(
    endpointPath: string,
    payload: Record<string, unknown>,
  ): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
    const response = await fetch(this.buildUrl(endpointPath), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.token}`,
        'cache-control': 'no-cache',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text.trim().length > 0) {
      try {
        const json = JSON.parse(text) as unknown;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          parsed = json as Record<string, unknown>;
        } else {
          parsed = { raw: json };
        }
      } catch {
        parsed = { rawText: text };
      }
    }

    return { ok: response.ok, status: response.status, body: parsed };
  }

  private interpretSaleResponse(
    sanitizedRequest: Record<string, unknown>,
    httpResult: { ok: boolean; status: number; body: Record<string, unknown> },
  ): ElectronicBillingResult {
    const body = httpResult.body;
    const dataObj =
      body['data'] && typeof body['data'] === 'object' && !Array.isArray(body['data'])
        ? (body['data'] as Record<string, unknown>)
        : body;

    const serie = pickFirstString(dataObj, ['serie', 'serie_comprobante']);
    const numero = pickFirstString(dataObj, ['numero', 'correlativo', 'numero_comprobante']);
    const fullNumber =
      pickFirstString(dataObj, ['numero_completo', 'comprobante', 'serie_numero']) ??
      (serie && numero ? `${serie}-${numero}` : null);

    const pdfUrl = pickFirstString(dataObj, [
      'url_pdf_a4',
      'enlace_del_pdf',
      'pdf_a4',
      'url_pdf',
      'pdf',
    ]);
    const ticketPdfUrl = pickFirstString(dataObj, [
      'url_pdf_ticket',
      'pdf_ticket',
      'ticket_pdf',
      'url_ticket',
    ]);
    const xmlUrl = pickFirstString(dataObj, ['url_xml', 'enlace_del_xml', 'xml']);
    const cdrUrl = pickFirstString(dataObj, ['url_cdr', 'enlace_del_cdr', 'cdr']);

    const apiResponseText =
      pickFirstString(body, ['mensaje', 'message', 'respuesta', 'error']) ??
      pickFirstString(dataObj, ['mensaje', 'message', 'respuesta_sunat', 'error']);

    const explicitFailure =
      body['success'] === false ||
      body['estado'] === false ||
      body['respuesta'] === 'error' ||
      !httpResult.ok;

    if (explicitFailure) {
      const isRejected =
        typeof apiResponseText === 'string' &&
        (apiResponseText.toLowerCase().includes('rechaz') ||
          apiResponseText.toLowerCase().includes('observ'));

      return {
        success: false,
        status: isRejected ? ExternalCpeStatus.REJECTED : ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: fullNumber,
        sunatPdfUrl: pdfUrl,
        sunatTicketPdfUrl: ticketPdfUrl,
        sunatXmlUrl: xmlUrl,
        sunatCdrUrl: cdrUrl,
        sanitizedRequest,
        rawResponse: body,
        errorMessage: apiResponseText ?? `Error HTTP ${httpResult.status} al emitir comprobante`,
      };
    }

    const acceptedBySunat =
      Boolean(cdrUrl) ||
      dataObj['aceptada_por_sunat'] === true ||
      String(dataObj['estado_sunat'] ?? '').toUpperCase() === 'ACEPTADO' ||
      String(body['respuesta'] ?? '').toLowerCase() === 'ok';

    return {
      success: true,
      status: acceptedBySunat ? ExternalCpeStatus.ACCEPTED : ExternalCpeStatus.SENT,
      provider: this.providerName,
      externalSeriesNumber: fullNumber,
      sunatPdfUrl: pdfUrl,
      sunatTicketPdfUrl: ticketPdfUrl,
      sunatXmlUrl: xmlUrl,
      sunatCdrUrl: cdrUrl,
      sanitizedRequest,
      rawResponse: body,
      errorMessage: null,
    };
  }

  async emitSale(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult> {
    const payload = this.buildSalePayload(input);
    const sanitizedRequest = sanitizePayload(payload);

    try {
      const res = await this.postJson('procesar_venta', payload);
      return this.interpretSaleResponse(sanitizedRequest, res);
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: null,
        sunatPdfUrl: null,
        sunatTicketPdfUrl: null,
        sunatXmlUrl: null,
        sunatCdrUrl: null,
        sanitizedRequest,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Timeout o error de red con proveedor SUNAT',
      };
    }
  }

  async emitNotaVenta(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult> {
    const payload = this.buildSalePayload({
      ...input,
      receiptType: ReceiptDocumentType.NOTA_VENTA,
    });
    const sanitizedRequest = sanitizePayload(payload);

    try {
      const res = await this.postJson('procesar_nota_venta', payload);
      return this.interpretSaleResponse(sanitizedRequest, res);
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: null,
        sunatPdfUrl: null,
        sunatTicketPdfUrl: null,
        sunatXmlUrl: null,
        sunatCdrUrl: null,
        sanitizedRequest,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Timeout o error de red con proveedor SUNAT',
      };
    }
  }

  async voidDocument(input: VoidElectronicDocumentInput): Promise<ElectronicVoidResult> {
    const [serie = '', numero = ''] = input.externalSeriesNumber.split('-');
    const payload: Record<string, unknown> = {
      contribuyente: {
        token_contribuyente: this.config.token,
        id_usuario_vendedor: this.config.sellerUserId,
        tipo_proceso: this.config.env,
        tipo_envio: 'inmediato',
      },
      cabecera_comprobante: {
        tipo_documento: mapReceiptTypeToSunatCode(input.receiptType),
        serie,
        numero,
        fecha_baja: formatDateLimaDMY(input.voidedAt),
        motivo: input.reason,
        idsucursal: this.config.branchId,
      },
    };
    const sanitizedRequest = sanitizePayload(payload);

    try {
      const res = await this.postJson('comunicacion_baja', payload);
      const explicitFailure =
        res.body['success'] === false || res.body['respuesta'] === 'error' || !res.ok;

      if (explicitFailure) {
        return {
          success: false,
          status: ExternalCpeStatus.ERROR,
          sanitizedRequest,
          rawResponse: res.body,
          errorMessage:
            pickFirstString(res.body, ['mensaje', 'message', 'error']) ??
            `HTTP ${res.status} en comunicación de baja`,
        };
      }

      return {
        success: true,
        status: ExternalCpeStatus.VOIDED,
        sanitizedRequest,
        rawResponse: res.body,
        errorMessage: null,
      };
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        sanitizedRequest,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Error de red en comunicación de baja SUNAT',
      };
    }
  }

  async emitCreditNote(input: EmitCreditNoteInput): Promise<ElectronicBillingResult> {
    const [serieRef = '', numeroRef = ''] = input.referenceSeriesNumber.split('-');
    const basePayload = this.buildSalePayload(input.baseInput);
    const cabecera = basePayload['cabecera_comprobante'] as Record<string, unknown>;
    cabecera['tipo_documento'] = '07';
    cabecera['tipo_documento_modifica'] = mapReceiptTypeToSunatCode(input.referenceReceiptType);
    cabecera['serie_modifica'] = serieRef;
    cabecera['numero_modifica'] = numeroRef;
    cabecera['motivo_nota'] = input.reason;
    cabecera['fecha_comprobante'] = formatDateLimaDMY(input.issuedAt);

    const sanitizedRequest = sanitizePayload(basePayload);

    try {
      const res = await this.postJson('procesar_notacredito', basePayload);
      return this.interpretSaleResponse(sanitizedRequest, res);
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: null,
        sunatPdfUrl: null,
        sunatTicketPdfUrl: null,
        sunatXmlUrl: null,
        sunatCdrUrl: null,
        sanitizedRequest,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Error de red al emitir Nota de Crédito SUNAT',
      };
    }
  }
}
