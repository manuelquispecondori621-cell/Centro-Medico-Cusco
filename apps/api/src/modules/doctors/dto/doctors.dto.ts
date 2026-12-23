import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DoctorAvailabilityMode, ProfessionalLicenseType } from '@prisma/client';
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
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { STRONG_PASSWORD_MESSAGE, STRONG_PASSWORD_REGEX } from '../../auth/dto/change-password.dto';

export class DoctorSpecialtyAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  specialtyId!: string;

  @ApiPropertyOptional({ example: 'RNE-21980' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  specialtyRegistryCode?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateDoctorDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'ID de usuario existente (si se omite, se crea usuario con rol MEDICO)',
  })
  @IsOptional()
  @IsUUID('4')
  userId?: string;

  @ApiPropertyOptional({ example: 'dr.mendoza' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(60)
  username?: string;

  @ApiPropertyOptional({ description: STRONG_PASSWORD_MESSAGE })
  @IsOptional()
  @IsString()
  @MinLength(6, { message: STRONG_PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  temporaryPassword?: string;

  @ApiPropertyOptional({ example: 'Carlos' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Mendoza' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ example: 'Salazar' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  secondLastName?: string;

  @ApiPropertyOptional({ example: 'cmendoza@clinica.local' })
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: '987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiProperty({
    example: 'DR-MEN01',
    description: 'Código corto único operativo (NO sustituye autenticación)',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'El código corto solo permite letras, números, guion y guion bajo',
  })
  shortCode!: string;

  @ApiProperty({ example: '054321' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(20)
  cmpNumber!: string;

  @ApiPropertyOptional({ example: '021980' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  rneNumber?: string;

  @ApiPropertyOptional({ enum: ProfessionalLicenseType, default: ProfessionalLicenseType.CMP })
  @IsOptional()
  @IsEnum(ProfessionalLicenseType)
  professionalLicenseType?: ProfessionalLicenseType;

  @ApiPropertyOptional({
    enum: DoctorAvailabilityMode,
    default: DoctorAvailabilityMode.FIXED,
    description: 'FIXED = médico fijo/permanente, ON_CALL = especialista por llamada bajo coordinación',
  })
  @IsOptional()
  @IsEnum(DoctorAvailabilityMode)
  availabilityMode?: DoctorAvailabilityMode;

  @ApiPropertyOptional({ default: 20, minimum: 5, maximum: 240 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  defaultSlotDurationMin?: number;

  @ApiPropertyOptional({ example: 'Dr. Carlos Mendoza Salazar — CMP 054321 / RNE 021980' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  signatureText?: string;

  @ApiPropertyOptional({ type: [DoctorSpecialtyAssignmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DoctorSpecialtyAssignmentDto)
  specialties?: DoctorSpecialtyAssignmentDto[];
}

export class UpdateDoctorDto {
  @ApiPropertyOptional({ example: 'Carlos' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Mendoza' })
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
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'DR-MEN01' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9_-]+$/)
  shortCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  cmpNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  rneNumber?: string;

  @ApiPropertyOptional({ enum: ProfessionalLicenseType })
  @IsOptional()
  @IsEnum(ProfessionalLicenseType)
  professionalLicenseType?: ProfessionalLicenseType;

  @ApiPropertyOptional({ enum: DoctorAvailabilityMode })
  @IsOptional()
  @IsEnum(DoctorAvailabilityMode)
  availabilityMode?: DoctorAvailabilityMode;

  @ApiPropertyOptional({ minimum: 5, maximum: 240 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  defaultSlotDurationMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  signatureText?: string;
}

export class UpdateDoctorSpecialtiesDto {
  @ApiProperty({ type: [DoctorSpecialtyAssignmentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DoctorSpecialtyAssignmentDto)
  specialties!: DoctorSpecialtyAssignmentDto[];
}

export class UpdateDoctorStatusDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class QueryDoctorsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;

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
