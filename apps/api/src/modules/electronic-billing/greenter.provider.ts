import {
  ExternalCpeStatus,
  ReceiptDocumentType,
  TaxAffectationType,
} from '@prisma/client';
import type {
  BillingProvider,
  ElectronicBillingResult,
  ElectronicVoidResult,
  EmitCreditNoteInput,
  EmitElectronicDocumentInput,
  VoidElectronicDocumentInput,
} from './billing-provider.interface';
import {
  mapPayerDocumentInfo,
  mapReceiptTypeToSunatCode,
  mapTaxAffectationToSunatCode,
  mapUnitMeasureCode,
} from './promedicon-facturalaya.provider';

export interface GreenterEmitterCompany {
  ruc: string;
  razonSocial: string;
  nombreComercial: string;
  direccion: string;
  ubigeo: string;
}

export interface GreenterProviderConfig {
  baseUrl: string;
  token: string;
  env: 'prueba' | 'produccion';
  timeoutMs: number;
  company: GreenterEmitterCompany;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatLimaIso(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}-05:00`;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

/**
 * Adaptador Opción A (S/ 0/mes): Greenter open-source (contenedor Docker local)
 * conectado directo a SUNAT Beta (pruebas gratis) o SUNAT Producción con Certificado Digital (CDT gratis).
 *
 * Contrato HTTP REST estándar compatible con Greenter API:
 * - POST ${baseUrl}/invoice/send (Factura 01 / Boleta 03)
 * - POST ${baseUrl}/note/send    (Nota de Crédito 07)
 * - POST ${baseUrl}/voided/send  (Comunicación de Baja)
 */
export class GreenterBillingProvider implements BillingProvider {
  readonly providerName = 'greenter_sunat';

  constructor(private readonly config: GreenterProviderConfig) {}

  buildInvoicePayload(input: EmitElectronicDocumentInput): Record<string, unknown> {
    const tipoDoc = mapReceiptTypeToSunatCode(input.receiptType);
    const defaultSeries =
      input.receiptType === ReceiptDocumentType.FACTURA
        ? 'F001'
        : input.receiptType === ReceiptDocumentType.BOLETA
          ? 'B001'
          : 'NV01';
    const serie = (input.receiptSeries || defaultSeries).trim().toUpperCase();
    const correlativo = String(input.receiptCorrelative ?? 1);

    const { tipoDocIdentidad, numeroDocumento } = mapPayerDocumentInfo(
      input.receiptType,
      input.payer.documentType,
      input.payer.documentNumber,
    );

    let mtoOperGravadas = 0;
    let mtoOperExoneradas = 0;
    let mtoOperInafectas = 0;
    let mtoIGV = 0;
    let mtoImpVenta = 0;

    const details = input.items.map((item) => {
      const tipAfeIgv = String(mapTaxAffectationToSunatCode(item.taxAffectation));
      const cantidad = Math.max(1, item.quantity);
      const precioUnitario = round2(item.unitPriceWithIgv);
      const totalLinea = round2(precioUnitario * cantidad);

      const isTaxed = item.taxAffectation === TaxAffectationType.TAXED_IGV;
      const mtoValorVenta = isTaxed ? round2(totalLinea / 1.18) : totalLinea;
      const mtoValorUnitario = round2(mtoValorVenta / cantidad);
      const igvLinea = isTaxed ? round2(totalLinea - mtoValorVenta) : 0;

      if (item.taxAffectation === TaxAffectationType.TAXED_IGV) {
        mtoOperGravadas = round2(mtoOperGravadas + mtoValorVenta);
        mtoIGV = round2(mtoIGV + igvLinea);
      } else if (item.taxAffectation === TaxAffectationType.EXONERATED) {
        mtoOperExoneradas = round2(mtoOperExoneradas + mtoValorVenta);
      } else {
        mtoOperInafectas = round2(mtoOperInafectas + mtoValorVenta);
      }
      mtoImpVenta = round2(mtoImpVenta + totalLinea);

      return {
        codProducto: item.serviceCode,
        unidad: mapUnitMeasureCode(item),
        descripcion: item.description,
        cantidad,
        mtoValorUnitario,
        mtoValorVenta,
        mtoBaseIgv: mtoValorVenta,
        porcentajeIgv: isTaxed ? 18 : 0,
        igv: igvLinea,
        tipAfeIgv,
        totalImpuestos: igvLinea,
        mtoPrecioUnitario: precioUnitario,
      };
    });

    const valorVenta = round2(mtoOperGravadas + mtoOperExoneradas + mtoOperInafectas);

    return {
      ublVersion: '2.1',
      tipoOperacion: '0101',
      tipoDoc,
      serie,
      correlativo,
      fechaEmision: formatLimaIso(input.paidAt),
      formaPago: {
        moneda: input.currency || 'PEN',
        tipo: 'Contado',
      },
      tipoMoneda: input.currency || 'PEN',
      company: {
        ruc: this.config.company.ruc,
        razonSocial: this.config.company.razonSocial,
        nombreComercial: this.config.company.nombreComercial || this.config.company.razonSocial,
        address: {
          ubigueo: this.config.company.ubigeo || '080101',
          direccion: this.config.company.direccion || 'CUSCO',
        },
      },
      client: {
        tipoDoc: String(tipoDocIdentidad),
        numDoc: numeroDocumento,
        rznSocial: input.payer.name || 'CLIENTES VARIOS',
        ...(input.payer.address ? { address: { direccion: input.payer.address } } : {}),
        ...(input.payer.email ? { email: input.payer.email } : {}),
      },
      mtoOperGravadas,
      mtoOperExoneradas,
      mtoOperInafectas,
      mtoIGV,
      totalImpuestos: mtoIGV,
      valorVenta,
      subTotal: mtoImpVenta,
      mtoImpVenta,
      details,
      observacion: input.observation,
      environment: this.config.env,
    };
  }

  private buildUrl(path: string): string {
    const base = this.config.baseUrl.replace(/\/+$/, '');
    const clean = path.replace(/^\/+/, '');
    return `${base}/${clean}`;
  }

  private async postJson(
    path: string,
    payload: Record<string, unknown>,
  ): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (this.config.token) {
      headers['Authorization'] = `Bearer ${this.config.token}`;
    }

    const response = await fetch(this.buildUrl(path), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text.trim().length > 0) {
      try {
        const json = JSON.parse(text) as unknown;
        parsed =
          json && typeof json === 'object' && !Array.isArray(json)
            ? (json as Record<string, unknown>)
            : { raw: json };
      } catch {
        parsed = { rawText: text };
      }
    }
    return { ok: response.ok, status: response.status, body: parsed };
  }

  private interpretResponse(
    seriesNumber: string,
    sanitizedRequest: Record<string, unknown>,
    httpResult: { ok: boolean; status: number; body: Record<string, unknown> },
  ): ElectronicBillingResult {
    const body = httpResult.body;
    const sunatResponse =
      body['sunatResponse'] && typeof body['sunatResponse'] === 'object'
        ? (body['sunatResponse'] as Record<string, unknown>)
        : body;
    const cdrResponse =
      sunatResponse['cdrResponse'] && typeof sunatResponse['cdrResponse'] === 'object'
        ? (sunatResponse['cdrResponse'] as Record<string, unknown>)
        : {};

    const sunatSuccess =
      httpResult.ok &&
      body['success'] !== false &&
      sunatResponse['success'] !== false;

    const cdrCode = pickString(cdrResponse, ['code']);
    const errorMsg =
      pickString(sunatResponse, ['error', 'message', 'mensaje']) ??
      pickString(body, ['error', 'message', 'mensaje']) ??
      pickString(cdrResponse, ['description']);

    if (!sunatSuccess) {
      const isRejected = Boolean(cdrCode && cdrCode !== '0');
      return {
        success: false,
        status: isRejected ? ExternalCpeStatus.REJECTED : ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: seriesNumber,
        sunatPdfUrl: pickString(body, ['pdfUrl', 'url_pdf']),
        sunatTicketPdfUrl: pickString(body, ['ticketPdfUrl', 'url_ticket']),
        sunatXmlUrl: pickString(body, ['xmlUrl', 'url_xml']),
        sunatCdrUrl: pickString(body, ['cdrUrl', 'url_cdr']),
        xmlBase64: pickString(body, ['xml', 'xmlBase64']),
        cdrZipBase64: pickString(sunatResponse, ['cdrZip', 'cdrZipBase64']),
        pdfBase64: pickString(body, ['pdfBase64']),
        sanitizedRequest,
        rawResponse: body,
        errorMessage: errorMsg ?? `Error HTTP ${httpResult.status} desde Greenter SUNAT`,
      };
    }

    const accepted = cdrCode === '0' || Boolean(sunatResponse['cdrZip']) || Boolean(body['cdrUrl']);

    return {
      success: true,
      status: accepted ? ExternalCpeStatus.ACCEPTED : ExternalCpeStatus.SENT,
      provider: this.providerName,
      externalSeriesNumber:
        pickString(body, ['numero_completo', 'seriesNumber']) ?? seriesNumber,
      sunatPdfUrl: pickString(body, ['pdfUrl', 'url_pdf']),
      sunatTicketPdfUrl: pickString(body, ['ticketPdfUrl', 'url_ticket']),
      sunatXmlUrl: pickString(body, ['xmlUrl', 'url_xml']),
      sunatCdrUrl: pickString(body, ['cdrUrl', 'url_cdr']),
      xmlBase64: pickString(body, ['xml', 'xmlBase64']),
      cdrZipBase64: pickString(sunatResponse, ['cdrZip', 'cdrZipBase64']),
      pdfBase64: pickString(body, ['pdfBase64']),
      sanitizedRequest,
      rawResponse: body,
      errorMessage: null,
    };
  }

  async emitSale(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult> {
    const payload = this.buildInvoicePayload(input);
    const serie = String(payload['serie']);
    const correlativo = String(payload['correlativo']).padStart(6, '0');
    const seriesNumber = `${serie}-${correlativo}`;

    try {
      const res = await this.postJson('invoice/send', payload);
      return this.interpretResponse(seriesNumber, payload, res);
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: seriesNumber,
        sunatPdfUrl: null,
        sunatTicketPdfUrl: null,
        sunatXmlUrl: null,
        sunatCdrUrl: null,
        sanitizedRequest: payload,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Timeout o error de red con contenedor Greenter',
      };
    }
  }

  async emitNotaVenta(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult> {
    // Las Notas de Venta (77) no se envían a SUNAT; se mantienen locales salvo que se use un PSE
    const serie = (input.receiptSeries || 'NV01').trim().toUpperCase();
    const correlativo = String(input.receiptCorrelative ?? 1).padStart(6, '0');
    return {
      success: true,
      status: ExternalCpeStatus.NOT_APPLICABLE,
      provider: this.providerName,
      externalSeriesNumber: `${serie}-${correlativo}`,
      sunatPdfUrl: null,
      sunatTicketPdfUrl: null,
      sunatXmlUrl: null,
      sunatCdrUrl: null,
      sanitizedRequest: { note: 'Nota de Venta es documento interno, no se envía a SUNAT.' },
      rawResponse: null,
      errorMessage: null,
    };
  }

  async voidDocument(input: VoidElectronicDocumentInput): Promise<ElectronicVoidResult> {
    const [serie = '', correlativo = ''] = input.externalSeriesNumber.split('-');
    const payload: Record<string, unknown> = {
      correlativo: '1',
      fecGeneracion: formatLimaIso(input.voidedAt),
      fecComunicacion: formatLimaIso(input.voidedAt),
      company: {
        ruc: this.config.company.ruc,
        razonSocial: this.config.company.razonSocial,
      },
      details: [
        {
          tipoDoc: mapReceiptTypeToSunatCode(input.receiptType),
          serie,
          correlativo: String(Number.parseInt(correlativo, 10) || correlativo),
          desMotivoBaja: input.reason,
        },
      ],
      environment: this.config.env,
    };

    try {
      const res = await this.postJson('voided/send', payload);
      if (!res.ok || res.body['success'] === false) {
        return {
          success: false,
          status: ExternalCpeStatus.ERROR,
          sanitizedRequest: payload,
          rawResponse: res.body,
          errorMessage:
            pickString(res.body, ['error', 'message', 'mensaje']) ??
            `HTTP ${res.status} en Comunicación de Baja Greenter`,
        };
      }
      return {
        success: true,
        status: ExternalCpeStatus.VOIDED,
        sanitizedRequest: payload,
        rawResponse: res.body,
        errorMessage: null,
      };
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        sanitizedRequest: payload,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Error de red en Comunicación de Baja Greenter',
      };
    }
  }

  async emitCreditNote(input: EmitCreditNoteInput): Promise<ElectronicBillingResult> {
    const base = this.buildInvoicePayload(input.baseInput);
    const payload: Record<string, unknown> = {
      ...base,
      tipoDoc: '07',
      tipDocAfectado: mapReceiptTypeToSunatCode(input.referenceReceiptType),
      numDocfectado: input.referenceSeriesNumber,
      codMotivo: '01',
      desMotivo: input.reason,
      fechaEmision: formatLimaIso(input.issuedAt),
    };
    const serie = String(payload['serie']);
    const correlativo = String(payload['correlativo']).padStart(6, '0');
    const seriesNumber = `${serie}-${correlativo}`;

    try {
      const res = await this.postJson('note/send', payload);
      return this.interpretResponse(seriesNumber, payload, res);
    } catch (error) {
      return {
        success: false,
        status: ExternalCpeStatus.ERROR,
        provider: this.providerName,
        externalSeriesNumber: seriesNumber,
        sunatPdfUrl: null,
        sunatTicketPdfUrl: null,
        sunatXmlUrl: null,
        sunatCdrUrl: null,
        sanitizedRequest: payload,
        rawResponse: null,
        errorMessage:
          error instanceof Error ? error.message : 'Error de red en Nota de Crédito Greenter',
      };
    }
  }
}
