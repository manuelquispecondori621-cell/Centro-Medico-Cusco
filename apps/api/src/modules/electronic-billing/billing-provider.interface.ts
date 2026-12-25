import type {
  BiologicalSex,
  ExternalCpeStatus,
  IdentityDocumentType,
  ReceiptDocumentType,
  ServiceType,
  TaxAffectationType,
} from '@prisma/client';

export interface ElectronicBillingLineItem {
  serviceCode: string;
  description: string;
  serviceType: ServiceType;
  taxAffectation: TaxAffectationType;
  unitPriceWithIgv: number;
  quantity: number;
}

export interface EmitElectronicDocumentInput {
  paymentId: string;
  paymentNumber: string;
  receiptType: ReceiptDocumentType;
  receiptSeries?: string | null;
  receiptCorrelative?: number | null;
  paidAt: Date;
  currency: string;
  discountPen: number;
  orderNumber: string;
  observation: string;
  paymentMethodCode: string;
  payer: {
    documentType: IdentityDocumentType | null;
    documentNumber: string | null;
    name: string;
    email: string | null;
    address: string | null;
    ubigeo: string | null;
    biologicalSex: BiologicalSex | null;
    birthDate: Date | null;
    phone: string | null;
  };
  items: ElectronicBillingLineItem[];
}

export interface VoidElectronicDocumentInput {
  paymentId: string;
  receiptType: ReceiptDocumentType;
  externalSeriesNumber: string;
  reason: string;
  voidedAt: Date;
}

export interface EmitCreditNoteInput {
  paymentId: string;
  referenceSeriesNumber: string;
  referenceReceiptType: ReceiptDocumentType;
  reason: string;
  issuedAt: Date;
  baseInput: EmitElectronicDocumentInput;
}

export interface ElectronicBillingResult {
  success: boolean;
  status: ExternalCpeStatus;
  provider: string;
  externalSeriesNumber: string | null;
  sunatPdfUrl: string | null;
  sunatTicketPdfUrl: string | null;
  sunatXmlUrl: string | null;
  sunatCdrUrl: string | null;
  pdfBase64?: string | null;
  xmlBase64?: string | null;
  cdrZipBase64?: string | null;
  sanitizedRequest: Record<string, unknown>;
  rawResponse: Record<string, unknown> | null;
  errorMessage: string | null;
}

export interface ElectronicVoidResult {
  success: boolean;
  status: ExternalCpeStatus;
  sanitizedRequest: Record<string, unknown>;
  rawResponse: Record<string, unknown> | null;
  errorMessage: string | null;
}

export interface BillingProvider {
  readonly providerName: string;
  emitSale(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult>;
  emitNotaVenta(input: EmitElectronicDocumentInput): Promise<ElectronicBillingResult>;
  voidDocument(input: VoidElectronicDocumentInput): Promise<ElectronicVoidResult>;
  emitCreditNote(input: EmitCreditNoteInput): Promise<ElectronicBillingResult>;
}
