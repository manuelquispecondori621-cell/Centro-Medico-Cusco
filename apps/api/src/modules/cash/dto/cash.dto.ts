import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CashMovementType,
  IdentityDocumentType,
  ReceiptDocumentType,
  ServiceType,
  SettlementStatus,
  TaxAffectationType,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MONEY_REGEX = /^\d+(?:\.\d{1,2})?$/;

function toStringTrimmed({ value }: { value: unknown }): unknown {
  if (typeof value === 'number') {
    return value.toFixed(2);
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}

// ============================================================================
// TARIFARIO (services_catalog)
// ============================================================================

export class QueryTariffDto {
  @ApiPropertyOptional({ description: 'Buscar por código o nombre del servicio' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ServiceType })
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @ApiPropertyOptional({ description: 'Incluir inactivos (true/false)' })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === true || value === 'true')
  includeInactive?: boolean;
}

export class CreateTariffServiceDto {
  @ApiProperty({ example: 'CONS-CARD-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Consulta Cardiología General' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: ServiceType, example: ServiceType.MEDICAL_CONSULTATION })
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @ApiProperty({ example: '100.00', description: 'Precio base en PEN (string decimal exacto)' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'basePricePen debe ser un monto decimal exacto (ej. 100.00)' })
  basePricePen!: string;

  @ApiPropertyOptional({ enum: TaxAffectationType, default: TaxAffectationType.TAXED_IGV })
  @IsOptional()
  @IsEnum(TaxAffectationType)
  taxAffectation?: TaxAffectationType;

  @ApiPropertyOptional({
    example: '50.00',
    description: 'Porcentaje honorario médico (0.00-100.00)',
  })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, {
    message: 'defaultDoctorFeePct debe ser un porcentaje válido (ej. 50.00)',
  })
  defaultDoctorFeePct?: string;
}

export class UpdateTariffServiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: ServiceType })
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @ApiPropertyOptional({ example: '120.00' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'basePricePen debe ser un monto decimal exacto (ej. 120.00)' })
  basePricePen?: string;

  @ApiPropertyOptional({ enum: TaxAffectationType })
  @IsOptional()
  @IsEnum(TaxAffectationType)
  taxAffectation?: TaxAffectationType;

  @ApiPropertyOptional({ example: '45.00' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'defaultDoctorFeePct debe ser un porcentaje válido' })
  defaultDoctorFeePct?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// ============================================================================
// CAJA: APERTURA, MOVIMIENTOS Y CIERRE
// ============================================================================

export class OpenCashClosureDto {
  @ApiProperty({ description: 'ID de la caja registradora (ej. CAJA-01)' })
  @IsUUID()
  cashRegisterId!: string;

  @ApiProperty({ example: '200.00', description: 'Fondo inicial de caja en efectivo (PEN)' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'openingBalancePen debe ser un monto decimal exacto' })
  openingBalancePen!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateCashMovementDto {
  @ApiProperty({
    enum: [CashMovementType.EXPENSE_OUTFLOW, CashMovementType.MANUAL_ADJUSTMENT],
  })
  @IsEnum(CashMovementType)
  movementType!: CashMovementType;

  @ApiPropertyOptional({
    enum: ['INFLOW', 'OUTFLOW'],
    description:
      'Para MANUAL_ADJUSTMENT: INFLOW (ingreso) u OUTFLOW (egreso). EXPENSE_OUTFLOW es siempre OUTFLOW.',
  })
  @IsOptional()
  @IsString()
  direction?: 'INFLOW' | 'OUTFLOW';

  @ApiProperty({ example: '25.00' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'amountPen debe ser un monto decimal exacto' })
  amountPen!: string;

  @ApiProperty({ example: 'Compra de útiles de recepción con boleta #001-442' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  description!: string;
}

export class CloseCashClosureDto {
  @ApiProperty({ example: '255.00', description: 'Efectivo físico contado al cierre (PEN)' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'countedCashPen debe ser un monto decimal exacto' })
  countedCashPen!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class QueryCashClosuresDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cashRegisterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;
}

// ============================================================================
// OBLIGACIONES (COBROS POR CITA Y VENTAS DIRECTAS)
// ============================================================================

export class CreateAppointmentObligationDto {
  @ApiProperty()
  @IsUUID()
  appointmentId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: '100.00', description: 'Sobrescribe precio base si se indica' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  unitPricePen?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  discountPen?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  discountReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateDirectSaleObligationDto {
  @ApiProperty()
  @IsUUID()
  patientId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  performingDoctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ancillaryOrderId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: '80.00' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  unitPricePen?: string;

  @ApiPropertyOptional({ example: '10.00' })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  discountPen?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  discountReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ApplyObligationDiscountDto {
  @ApiProperty({ example: '15.00' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  discountPen!: string;

  @ApiProperty({ example: 'Convenio corporativo / campaña preventiva' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  discountReason!: string;
}

export class CancelObligationDto {
  @ApiProperty({ example: 'Paciente desistió del servicio antes de pagar' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;
}

export class QueryObligationsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ enum: ['PENDING', 'PARTIAL', 'PAID', 'CANCELLED'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: ['APPOINTMENT', 'DIRECT_SALE', 'ANCILLARY'] })
  @IsOptional()
  @IsString()
  originType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;
}

// ============================================================================
// PAGOS (COMPLETOS, PARCIALES Y COMBINADOS), ANULACIONES Y DEVOLUCIONES
// ============================================================================

export class PaymentLegDto {
  @ApiProperty({
    example: 'CASH',
    description:
      'Código del método: CASH (EFECTIVO), YAPE, PLIN, CARD_POS (POS), BANK_TRANSFER (TRANSFERENCIA)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  paymentMethodCode!: string;

  @ApiProperty({ example: '60.00', description: 'Monto exacto en PEN de este medio de pago' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'amountPen debe ser un monto decimal exacto (ej. 60.00)' })
  amountPen!: string;

  @ApiPropertyOptional({ example: 'OP-YAPE-987654' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  externalReference?: string;

  @ApiPropertyOptional({ description: 'Clave de idempotencia única por pierna de pago' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}

export class PayObligationDto {
  @ApiPropertyOptional({
    description:
      'ID de cierre de caja abierto (si se omite, usa la caja abierta del usuario o CAJA-01)',
  })
  @IsOptional()
  @IsUUID()
  cashClosureId?: string;

  @ApiPropertyOptional({
    description:
      'Clave de idempotencia del lote de pago (previene cobros duplicados ante reintentos)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  idempotencyKey?: string;

  @ApiPropertyOptional({
    enum: ReceiptDocumentType,
    default: ReceiptDocumentType.NOTA_VENTA,
    description: 'Tipo de comprobante interno: NOTA_VENTA, BOLETA o FACTURA',
  })
  @IsOptional()
  @IsEnum(ReceiptDocumentType)
  receiptType?: ReceiptDocumentType;

  @ApiProperty({
    type: [PaymentLegDto],
    description:
      'Uno o más medios de pago (ej. S/ 60 Efectivo + S/ 40 Yape). Cada ítem crea un Payment independiente.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaymentLegDto)
  legs!: PaymentLegDto[];

  @ApiPropertyOptional({ enum: IdentityDocumentType })
  @IsOptional()
  @IsEnum(IdentityDocumentType)
  payerDocumentType?: IdentityDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  payerDocumentNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  payerName?: string;

  @ApiPropertyOptional({ description: 'Dirección fiscal del pagador (obligatoria para Factura SUNAT)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  payerAddress?: string;

  @ApiPropertyOptional({ description: 'Correo electrónico del pagador para envío de comprobante' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  payerEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class VoidPaymentDto {
  @ApiProperty({ example: 'Error en selección de método de pago por cajero' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;
}

export class RefundPaymentDto {
  @ApiProperty({ example: '20.00', description: 'Monto exacto a devolver en PEN' })
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX, { message: 'amountPen debe ser un monto decimal exacto' })
  amountPen!: string;

  @ApiProperty({ example: 'Devolución parcial por examen no realizado' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;

  @ApiPropertyOptional({
    description: 'Cierre de caja abierto donde se registra el egreso de devolución',
  })
  @IsOptional()
  @IsUUID()
  cashClosureId?: string;
}

export class QueryPaymentsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cashClosureId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentMethodCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;
}

// ============================================================================
// LIQUIDACIÓN DE HONORARIOS MÉDICOS
// ============================================================================

export class CreateDoctorSettlementDto {
  @ApiProperty()
  @IsUUID()
  doctorId!: string;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  periodStart!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  periodEnd!: string;

  @ApiPropertyOptional({
    example: '0.00',
    description: 'Retenciones exactas en PEN (ej. 8% Renta 4ta)',
  })
  @IsOptional()
  @Transform(toStringTrimmed)
  @IsString()
  @Matches(MONEY_REGEX)
  retentionsPen?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateDoctorSettlementStatusDto {
  @ApiProperty({
    enum: [SettlementStatus.APPROVED, SettlementStatus.PAID, SettlementStatus.CANCELLED],
  })
  @IsEnum(SettlementStatus)
  status!: SettlementStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class QueryDoctorSettlementsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ enum: SettlementStatus })
  @IsOptional()
  @IsEnum(SettlementStatus)
  status?: SettlementStatus;
}

// ============================================================================
// REPORTES FINANCIEROS (FILTROS POR FECHA Y PROFESIONAL)
// ============================================================================

export class FinancialReportQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Fecha inicial (YYYY-MM-DD, zona America/Lima)',
  })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Fecha final (YYYY-MM-DD, zona America/Lima)',
  })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ description: 'Filtrar por médico (UUID)' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por cajero/usuario (UUID)' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por caja registradora (UUID)' })
  @IsOptional()
  @IsUUID()
  cashRegisterId?: string;
}
