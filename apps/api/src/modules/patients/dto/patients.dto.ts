import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AllergenType,
  AllergySeverity,
  BiologicalSex,
  BloodType,
  ClinicalRecordStatus,
  IdentityDocumentType,
  MedicalHistoryCategory,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreatePatientContactDto {
  @ApiProperty({ example: 'Rosa Quispe Huamán' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  fullName!: string;

  @ApiProperty({ example: 'Madre' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  relationship!: string;

  @ApiPropertyOptional({ enum: IdentityDocumentType })
  @IsOptional()
  @IsEnum(IdentityDocumentType)
  identifierType?: IdentityDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  identifierNumber?: string;

  @ApiProperty({ example: '987654321' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isEmergencyContact?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isLegalRepresentative?: boolean;
}

export class CreatePatientAllergyDto {
  @ApiProperty({ enum: AllergenType, example: AllergenType.MEDICATION })
  @IsEnum(AllergenType)
  allergenType!: AllergenType;

  @ApiProperty({ example: 'Penicilina' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  allergenName!: string;

  @ApiPropertyOptional({ example: 'Urticaria generalizada' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reactionDescription?: string;

  @ApiProperty({ enum: AllergySeverity, example: AllergySeverity.SEVERE })
  @IsEnum(AllergySeverity)
  severity!: AllergySeverity;

  @ApiPropertyOptional({ enum: ClinicalRecordStatus, default: ClinicalRecordStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ClinicalRecordStatus)
  clinicalStatus?: ClinicalRecordStatus;

  @ApiPropertyOptional({ example: '2020-03-15' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'onsetDate debe usar formato YYYY-MM-DD' })
  onsetDate?: string;
}

export class CreatePatientMedicalHistoryDto {
  @ApiProperty({ enum: MedicalHistoryCategory, example: MedicalHistoryCategory.PATHOLOGICAL })
  @IsEnum(MedicalHistoryCategory)
  category!: MedicalHistoryCategory;

  @ApiProperty({ example: 'Hipertensión arterial esencial' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  conditionName!: string;

  @ApiPropertyOptional({
    example: 'Padre',
    description: 'Parentesco cuando category = FAMILY (antecedente familiar)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  familyRelationship?: string;

  @ApiPropertyOptional({ enum: ClinicalRecordStatus, default: ClinicalRecordStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ClinicalRecordStatus)
  clinicalStatus?: ClinicalRecordStatus;

  @ApiPropertyOptional({ example: 2018, minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  diagnosedYear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreatePatientDto {
  @ApiProperty({ enum: IdentityDocumentType, example: IdentityDocumentType.DNI })
  @IsEnum(IdentityDocumentType)
  identifierType!: IdentityDocumentType;

  @ApiProperty({ example: '45891234' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(40)
  identifierNumber!: string;

  @ApiPropertyOptional({ default: 'PER' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(3)
  issuingCountry?: string;

  @ApiPropertyOptional({ example: 'HC-2026-000101' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  medicalRecordNumber?: string;

  @ApiProperty({ example: 'María Elena' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({ example: 'Quispe' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @ApiPropertyOptional({ example: 'Huamán' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  secondLastName?: string;

  @ApiProperty({ example: '1991-07-18' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'birthDate debe usar formato YYYY-MM-DD' })
  birthDate!: string;

  @ApiProperty({ enum: BiologicalSex, example: BiologicalSex.FEMALE })
  @IsEnum(BiologicalSex)
  biologicalSex!: BiologicalSex;

  @ApiPropertyOptional({ enum: BloodType })
  @IsOptional()
  @IsEnum(BloodType)
  bloodType?: BloodType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  maritalStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  occupation?: string;

  @ApiPropertyOptional({ example: '987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: '+51987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  whatsappPhone?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: '150101' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'El código UBIGEO debe tener 6 dígitos' })
  ubigeoCode?: string;

  @ApiPropertyOptional({ example: 'Av. Arequipa 1250, Lima' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine?: string;

  @ApiPropertyOptional({ type: [CreatePatientContactDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientContactDto)
  emergencyContacts?: CreatePatientContactDto[];

  @ApiPropertyOptional({ type: [CreatePatientAllergyDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientAllergyDto)
  allergies?: CreatePatientAllergyDto[];

  @ApiPropertyOptional({ type: [CreatePatientMedicalHistoryDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientMedicalHistoryDto)
  medicalHistories?: CreatePatientMedicalHistoryDto[];
}

export class UpdatePatientDto {
  @ApiPropertyOptional({ enum: IdentityDocumentType })
  @IsOptional()
  @IsEnum(IdentityDocumentType)
  identifierType?: IdentityDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  identifierNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(3)
  issuingCountry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  secondLastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'birthDate debe usar formato YYYY-MM-DD' })
  birthDate?: string;

  @ApiPropertyOptional({ enum: BiologicalSex })
  @IsOptional()
  @IsEnum(BiologicalSex)
  biologicalSex?: BiologicalSex;

  @ApiPropertyOptional({ enum: BloodType })
  @IsOptional()
  @IsEnum(BloodType)
  bloodType?: BloodType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  maritalStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  occupation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  whatsappPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'El código UBIGEO debe tener 6 dígitos' })
  ubigeoCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine?: string;
}

export class UpdatePatientStatusDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class QueryPatientsDto {
  @ApiPropertyOptional({ description: 'Búsqueda por nombres, apellidos, DNI/CE o N° HC' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ enum: IdentityDocumentType })
  @IsOptional()
  @IsEnum(IdentityDocumentType)
  identifierType?: IdentityDocumentType;

  @ApiPropertyOptional({ example: '45891234' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  identifierNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}
