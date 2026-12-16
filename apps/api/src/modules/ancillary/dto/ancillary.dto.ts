import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderPriority } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAncillaryOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  patientId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Atención / consulta clínica vinculada' })
  @IsOptional()
  @IsUUID('4')
  consultationId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  orderedByDoctorId?: string;

  @ApiProperty({
    example: 'LABORATORIO',
    description: 'LABORATORIO | ECOGRAFIA | RADIOGRAFIA | OTROS',
  })
  @IsString()
  @IsNotEmpty()
  ancillaryType!: string;

  @ApiPropertyOptional({ example: 'Hemograma completo + Glucosa basal' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  requestedStudyName?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'IDs de exámenes marcados con check del catálogo de estudios',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  studyIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Exámenes adicionales escritos manualmente fuera del catálogo',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customStudies?: string[];

  @ApiPropertyOptional({
    description: 'Datos estructurados de la orden (ayuno, embarazo/FUR, medicación, preparación)',
  })
  @IsOptional()
  @IsObject()
  requestDetails?: Record<string, unknown>;

  @ApiPropertyOptional({ enum: OrderPriority, default: OrderPriority.ROUTINE })
  @IsOptional()
  @IsEnum(OrderPriority)
  priority?: OrderPriority;

  @ApiPropertyOptional({ example: 'Descarte de anemia y control metabólico' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  clinicalIndication?: string;

  @ApiPropertyOptional({ example: 'Paciente debe acudir en ayunas de 8 horas' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observations?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  cie10Id?: string;
}

export class QueryAncillaryOrdersDto {
  @ApiPropertyOptional({ description: 'PENDIENTE | EN_PROCESO | COMPLETADA | CANCELADA' })
  @IsOptional()
  @IsString()
  trayStatus?: string;

  @ApiPropertyOptional({ description: 'LABORATORIO | ECOGRAFIA | RADIOGRAFIA | OTROS' })
  @IsOptional()
  @IsString()
  ancillaryType?: string;

  @ApiPropertyOptional({ enum: OrderPriority })
  @IsOptional()
  @IsEnum(OrderPriority)
  priority?: OrderPriority;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  patientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultationId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  orderedByDoctorId?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dateFrom debe tener formato YYYY-MM-DD' })
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dateTo debe tener formato YYYY-MM-DD' })
  dateTo?: string;

  @ApiPropertyOptional({ description: 'Buscar por N° orden, estudio, nombre, DNI o HC' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;
}

export class ChangeAncillaryOrderStatusDto {
  @ApiProperty({
    example: 'EN_PROCESO',
    description: 'PENDIENTE | EN_PROCESO | COMPLETADA | CANCELADA',
  })
  @IsString()
  @IsNotEmpty()
  status!: string;

  @ApiPropertyOptional({ example: 'Muestra tomada y enviada a procesamiento' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class CreateAncillaryResultDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Atención / consulta vinculada' })
  @IsOptional()
  @IsUUID('4')
  consultationId?: string;

  @ApiProperty({ example: 'Informe de Hemograma Completo' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  reportTitle!: string;

  @ApiProperty({
    example: 'Hemoglobina: 13.4 g/dL, Leucocitos: 6,800 /mm3, Plaquetas: 240,000 /mm3.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(15000)
  reportContent!: string;

  @ApiPropertyOptional({ example: 'Valores dentro de rangos de referencia.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summaryText?: string;

  @ApiPropertyOptional({ example: 'Muestra sin hemólisis.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observations?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  structuredValues?: Record<string, unknown>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isCriticalAbnormal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  performedAt?: string;

  @ApiPropertyOptional({ type: [String], description: 'IDs de documentos adjuntos ya cargados' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  documentIds?: string[];

  @ApiPropertyOptional({
    default: false,
    description:
      'Si es true y el usuario tiene permiso ancillary_results.validate, autoriza de inmediato',
  })
  @IsOptional()
  @IsBoolean()
  authorizeNow?: boolean;
}

export class UpdateAncillaryResultDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reportTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(15000)
  reportContent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summaryText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observations?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  structuredValues?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCriticalAbnormal?: boolean;
}

export class AuthorizeAncillaryResultDto {
  @ApiPropertyOptional({ example: 'Validado clínicamente y liberado para historia clínica' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observations?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  markOrderCompleted?: boolean;
}
