import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class QueryCie10Dto {
  @ApiPropertyOptional({ description: 'Búsqueda por código CIE-10 o descripción' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional({ description: 'Capítulo CIE-10' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  chapter?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  onlySelectable?: boolean;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}

export class Cie10ImportItemDto {
  @ApiProperty({ example: 'I10' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(10)
  code!: string;

  @ApiProperty({ example: 'Hipertensión esencial (primaria)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  description!: string;

  @ApiPropertyOptional({ example: 'IX' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  chapter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  parentCode?: string;

  @ApiPropertyOptional({ example: 'MINSA-2026' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  catalogVersion?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isSelectable?: boolean;
}

export class ImportCie10JsonDto {
  @ApiProperty({ type: [Cie10ImportItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => Cie10ImportItemDto)
  items!: Cie10ImportItemDto[];
}

export class QueryMedicationsDto {
  @ApiPropertyOptional({ description: 'Buscar por código, DCI, marca, concentración o forma' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : value === 'true' || value === true))
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}

export class UpsertMedicationDto {
  @ApiProperty({ example: 'MED-LOS50' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Losartán Potásico' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  genericName!: string;

  @ApiPropertyOptional({ example: 'Cozaar' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  commercialName?: string;

  @ApiPropertyOptional({ example: 'Caja x 30 tabletas recubiertas' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  presentation?: string;

  @ApiProperty({ example: '50 mg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  concentration!: string;

  @ApiProperty({ example: 'Tableta recubierta' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  pharmaceuticalForm!: string;

  @ApiProperty({ example: 'Oral' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  administrationRoute!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isControlled?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryProtocolsDto {
  @ApiPropertyOptional({ description: 'Buscar por motivo de consulta, nombre o palabra clave' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ default: 12, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 12;
}

export class ProtocolDiagnosisInputDto {
  @ApiProperty({ example: 'J00' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  code!: string;

  @ApiPropertyOptional({ example: 'PRESUNTIVO' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  diagnosisType?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateProtocolDto {
  @ApiProperty({ example: 'Resfriado común / IRA viral' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'Tos, congestión nasal y malestar general' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  chiefComplaintText!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  illnessDuration?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  anamnesis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  physicalExam?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  assessment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  clinicalPlan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  recommendations?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  warningSigns?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  nextControlDays?: number;

  @ApiPropertyOptional({ type: [ProtocolDiagnosisInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProtocolDiagnosisInputDto)
  suggestedDiagnoses?: ProtocolDiagnosisInputDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  medicationGroupCodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studyPanelCodes?: string[];
}

export class QueryMedicationGroupsDto {
  @ApiPropertyOptional({ description: 'Buscar por nombre, indicación o palabra clave (ej. IRA, ITU, gastritis)' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional({ description: 'ADULT | PEDIATRIC | ALL' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  population?: string;

  @ApiPropertyOptional({ default: 40, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 40;
}

export class QueryAncillaryStudiesDto {
  @ApiPropertyOptional({ description: 'LABORATORIO | ECOGRAFIA | RADIOGRAFIA | OTROS' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  ancillaryType?: string;

  @ApiPropertyOptional({ description: 'Buscar examen por nombre, sección o palabra clave' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;
}
