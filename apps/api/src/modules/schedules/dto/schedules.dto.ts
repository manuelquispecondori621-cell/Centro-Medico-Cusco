import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ScheduleExceptionType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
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
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateConsultingRoomDto {
  @ApiProperty({ example: 'CONS-101' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @ApiProperty({ example: 'Consultorio 101 - Cardiología' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Piso 1' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  floor?: string;

  @ApiPropertyOptional({ example: 'Consulta Externa' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;
}

export class UpdateConsultingRoomDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  floor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;
}

export class UpdateStatusDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class CreateDoctorScheduleDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  doctorId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  specialtyId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiProperty({ minimum: 1, maximum: 7, description: '1 = Lunes, 7 = Domingo' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek!: number;

  @ApiProperty({ example: '08:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'startTime debe tener formato HH:mm' })
  startTime!: string;

  @ApiProperty({ example: '17:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'endTime debe tener formato HH:mm' })
  endTime!: string;

  @ApiPropertyOptional({ example: '13:00', description: 'Hora inicio de descanso intrajornada' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'breakStartTime debe tener formato HH:mm' })
  breakStartTime?: string;

  @ApiPropertyOptional({ example: '14:00', description: 'Hora fin de descanso intrajornada' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'breakEndTime debe tener formato HH:mm' })
  breakEndTime?: string;

  @ApiProperty({ default: 20, minimum: 5, maximum: 240 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMin = 20;

  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validFrom debe tener formato YYYY-MM-DD' })
  validFrom!: string;

  @ApiPropertyOptional({ example: '2027-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validTo debe tener formato YYYY-MM-DD' })
  validTo?: string;
}

export class CreateDoctorScheduleBatchDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  doctorId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  specialtyId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiProperty({
    type: [Number],
    example: [1, 2, 3, 4, 5],
    description: 'Lista de días de la semana (1 = Lunes, 7 = Domingo)',
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Debe seleccionar al menos un día de atención' })
  @ArrayMaxSize(7)
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  daysOfWeek!: number[];

  @ApiProperty({ example: '08:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'startTime debe tener formato HH:mm' })
  startTime!: string;

  @ApiProperty({ example: '17:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'endTime debe tener formato HH:mm' })
  endTime!: string;

  @ApiPropertyOptional({ example: '13:00', description: 'Hora inicio de descanso intrajornada' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'breakStartTime debe tener formato HH:mm' })
  breakStartTime?: string;

  @ApiPropertyOptional({ example: '14:00', description: 'Hora fin de descanso intrajornada' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'breakEndTime debe tener formato HH:mm' })
  breakEndTime?: string;

  @ApiProperty({ default: 20, minimum: 5, maximum: 240 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMin = 20;

  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validFrom debe tener formato YYYY-MM-DD' })
  validFrom!: string;

  @ApiPropertyOptional({ example: '2027-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validTo debe tener formato YYYY-MM-DD' })
  validTo?: string;
}

export class UpdateDoctorScheduleDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek?: number;

  @ApiPropertyOptional({ example: '08:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  startTime?: string;

  @ApiPropertyOptional({ example: '17:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  endTime?: string;

  @ApiPropertyOptional({ example: '13:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  breakStartTime?: string | null;

  @ApiPropertyOptional({ example: '14:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  breakEndTime?: string | null;

  @ApiPropertyOptional({ minimum: 5, maximum: 240 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMin?: number;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validFrom?: string;

  @ApiPropertyOptional({ example: '2027-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validTo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QuerySchedulesDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  isActive?: boolean;
}

export class CreateScheduleExceptionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  doctorId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiProperty({ enum: ScheduleExceptionType, example: ScheduleExceptionType.BLOCKED })
  @IsEnum(ScheduleExceptionType)
  exceptionType!: ScheduleExceptionType;

  @ApiProperty({ example: '2026-12-21T15:00:00-05:00' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-21T16:00:00-05:00' })
  @IsDateString()
  endsAt!: string;

  @ApiProperty({ example: 'Reunión clínica / bloqueo temporal de agenda' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}

export class QueryExceptionsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  isActive?: boolean;
}

export class CreateHolidayDto {
  @ApiProperty({ example: '2026-12-25' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'holidayDate debe usar formato YYYY-MM-DD' })
  holidayDate!: string;

  @ApiProperty({ example: 'Navidad' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isNational?: boolean;
}

export class UpdateHolidayDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isNational?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryAvailabilityDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  doctorId!: string;

  @ApiProperty({ example: '2026-12-21' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date debe usar formato YYYY-MM-DD' })
  date!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;
}
