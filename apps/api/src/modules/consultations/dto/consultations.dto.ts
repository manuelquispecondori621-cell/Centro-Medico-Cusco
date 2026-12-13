import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  RECTIFIABLE_CONSULTATION_SECTIONS,
  type RectifiableConsultationSection,
} from '../clinical-calculations.util';

export class QueryWorkbenchDto {
  @ApiPropertyOptional({ example: '2026-12-21', description: 'Fecha (YYYY-MM-DD, America/Lima)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date debe tener formato YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;
}

export class StartConsultationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  appointmentId!: string;

  @ApiPropertyOptional({ example: 'Control de presión arterial y cefalea leve' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  chiefComplaint?: string;

  @ApiPropertyOptional({ example: '3 días' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  illnessDuration?: string;
}

export class VitalSignsInputDto {
  @ApiPropertyOptional({ example: 120, minimum: 40, maximum: 300 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(40)
  @Max(300)
  systolicBpMmhg?: number | null;

  @ApiPropertyOptional({ example: 80, minimum: 20, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(20)
  @Max(200)
  diastolicBpMmhg?: number | null;

  @ApiPropertyOptional({ example: 74, minimum: 20, maximum: 260 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(20)
  @Max(260)
  heartRateBpm?: number | null;

  @ApiPropertyOptional({ example: 16, minimum: 4, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(4)
  @Max(90)
  respiratoryRateRpm?: number | null;

  @ApiPropertyOptional({ example: 36.7, minimum: 30, maximum: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(30)
  @Max(45)
  temperatureCelsius?: number | null;

  @ApiPropertyOptional({ example: 98, minimum: 30, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(30)
  @Max(100)
  oxygenSaturationPct?: number | null;

  @ApiPropertyOptional({ example: 72.5, minimum: 0.3, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.3)
  @Max(500)
  weightKg?: number | null;

  @ApiPropertyOptional({ example: 170, minimum: 20, maximum: 260 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(20)
  @Max(260)
  heightCm?: number | null;

  @ApiPropertyOptional({ example: 96, minimum: 10, maximum: 1500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(10)
  @Max(1500)
  capillaryGlucoseMgDl?: number | null;

  @ApiPropertyOptional({ example: 2, minimum: 0, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  painScaleScore?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string | null;
}

export class ConsultationDiagnosisInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  cie10Id!: string;

  @ApiProperty({ example: 'DEFINITIVO', description: 'PRESUNTIVO | DEFINITIVO | REPETITIVO' })
  @IsString()
  @IsNotEmpty()
  diagnosisType!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clinicalNotes?: string;
}

export class SaveConsultationDraftDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  chiefComplaint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  illnessDuration?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  anamnesis?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  physicalExam?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  assessment?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  clinicalPlan?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  evolution?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  recommendations?: string | null;

  @ApiPropertyOptional({ example: '2027-01-21', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'nextControlDate debe tener formato YYYY-MM-DD' })
  nextControlDate?: string | null;

  @ApiPropertyOptional({ description: 'SOAP - Subjetivo' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  soapSubjective?: string | null;

  @ApiPropertyOptional({ description: 'SOAP - Objetivo' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  soapObjective?: string | null;

  @ApiPropertyOptional({ description: 'SOAP - Evaluación' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  soapAssessment?: string | null;

  @ApiPropertyOptional({ description: 'SOAP - Plan' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  soapPlan?: string | null;

  @ApiPropertyOptional({ type: VitalSignsInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => VitalSignsInputDto)
  vitalSigns?: VitalSignsInputDto;

  @ApiPropertyOptional({ type: [ConsultationDiagnosisInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsultationDiagnosisInputDto)
  diagnoses?: ConsultationDiagnosisInputDto[];

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class FinalizeConsultationDto {
  @ApiPropertyOptional({
    type: SaveConsultationDraftDto,
    description:
      'Borrador final opcional guardado atómicamente antes de firmar para evitar pérdida de datos',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SaveConsultationDraftDto)
  draft?: SaveConsultationDraftDto;
}

export class CreateEvolutionNoteDto {
  @ApiProperty({ example: 'Paciente refiere mejoría parcial tras reposo.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(5000)
  content!: string;
}

export class CreateAddendumDto {
  @ApiProperty({ example: 'Se adjunta precisión clínica de control posterior a revisión.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(5000)
  content!: string;

  @ApiPropertyOptional({ example: 'Aclaración clínica complementaria' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateRectificationDto {
  @ApiProperty({ enum: RECTIFIABLE_CONSULTATION_SECTIONS })
  @IsIn(RECTIFIABLE_CONSULTATION_SECTIONS)
  targetSection!: RectifiableConsultationSection;

  @ApiProperty({ example: 'Corrección de fecha de inicio de síntomas referida por el paciente' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;

  @ApiProperty({ example: 'El cuadro clínico inició hace 5 días y no hace 3 días.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(5000)
  rectifiedContent!: string;
}
