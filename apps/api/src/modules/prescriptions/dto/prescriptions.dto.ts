import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PrescriptionItemInputDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'ID del catálogo de medicamentos' })
  @IsOptional()
  @IsUUID('4')
  medicationId?: string;

  @ApiPropertyOptional({ example: 'Losartán Potásico' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  medicationName?: string;

  @ApiPropertyOptional({ example: 'Cozaar' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  commercialName?: string;

  @ApiPropertyOptional({ example: 'Caja x 30 tabletas' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  presentation?: string;

  @ApiPropertyOptional({ example: '50 mg' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  concentration?: string;

  @ApiPropertyOptional({ example: 'Tableta recubierta' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  pharmaceuticalForm?: string;

  @ApiProperty({ example: '1 tableta (50 mg)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  dose!: string;

  @ApiProperty({ example: 'Cada 12 horas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  frequency!: string;

  @ApiProperty({ example: '30 días' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  duration!: string;

  @ApiProperty({ example: 'Oral' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  administrationRoute!: string;

  @ApiProperty({ example: 60, minimum: 0.01 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  totalQuantity!: number;

  @ApiProperty({ example: 'Tabletas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  quantityUnit!: string;

  @ApiPropertyOptional({ example: 'Tomar después del desayuno y cena con agua' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  instructions?: string;
}

export class CreatePrescriptionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  consultationId!: string;

  @ApiPropertyOptional({ example: '2027-01-21', description: 'Fecha de vigencia (YYYY-MM-DD)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validUntil debe tener formato YYYY-MM-DD' })
  validUntil?: string;

  @ApiPropertyOptional({ example: 'Controlar presión arterial diariamente y acudir a control.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  generalIndications?: string;

  @ApiProperty({ type: [PrescriptionItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items!: PrescriptionItemInputDto[];

  // Mini consentimiento informado / conformidad del paciente
  @ApiPropertyOptional({ default: true, description: 'Confirmación de explicación al paciente' })
  @IsOptional()
  @IsBoolean()
  consentAcknowledged?: boolean;

  @ApiPropertyOptional({ description: 'Texto del mini consentimiento que se imprime en la receta' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  consentText?: string;

  @ApiPropertyOptional({ description: 'Checklist de puntos explicados al paciente' })
  @IsOptional()
  @IsObject()
  consentChecklist?: Record<string, boolean>;

  @ApiPropertyOptional({ example: 'PATIENT', description: 'PATIENT | REPRESENTATIVE' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  consentGivenBy?: string;

  @ApiPropertyOptional({ example: 'Juan Pérez Quispe' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  consentSignerName?: string;

  @ApiPropertyOptional({ example: '71234567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  consentSignerDocument?: string;

  @ApiPropertyOptional({ example: 'Madre / Apoderado' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  consentSignerRelation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  consentNotes?: string;
}

export class QueryPrescriptionsDto {
  @ApiPropertyOptional({ description: 'Buscar por número de receta, paciente o médico' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  patientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;
}
