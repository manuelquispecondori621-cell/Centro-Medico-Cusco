import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClinicalDocumentType, DocumentRelationTargetType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UploadDocumentDto {
  @ApiProperty({ example: 'Informe Hemograma Completo' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    enum: ClinicalDocumentType,
    default: ClinicalDocumentType.ANCILLARY_RESULT_REPORT,
  })
  @IsOptional()
  @IsEnum(ClinicalDocumentType)
  documentType?: ClinicalDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  patientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  appointmentId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultationId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  ancillaryOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  ancillaryResultId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : value === 'true' || value === true))
  @IsBoolean()
  isConfidential?: boolean;
}

export class UploadDocumentVersionDto {
  @ApiPropertyOptional({ example: 'Corrección de imagen más nítida' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  changeNotes?: string;
}

export class LinkDocumentRelationDto {
  @ApiProperty({ enum: DocumentRelationTargetType })
  @IsEnum(DocumentRelationTargetType)
  targetType!: DocumentRelationTargetType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  targetId!: string;

  @ApiPropertyOptional({ default: 'ATTACHMENT' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  relationRole?: string;
}

export class DeleteDocumentDto {
  @ApiProperty({ example: 'Archivo cargado por error en paciente equivocado' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}

export class QueryDocumentsDto {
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
  ancillaryOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  ancillaryResultId?: string;

  @ApiPropertyOptional({ enum: ClinicalDocumentType })
  @IsOptional()
  @IsEnum(ClinicalDocumentType)
  documentType?: ClinicalDocumentType;
}
