import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentType, BookingChannel, QueuePriority } from '@prisma/client';
import { Type } from 'class-transformer';
import {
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
} from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  patientId!: string;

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

  @ApiProperty({ example: '2026-12-21T09:00:00-05:00' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-21T09:20:00-05:00' })
  @IsDateString()
  endsAt!: string;

  @ApiPropertyOptional({ enum: AppointmentType, default: AppointmentType.FIRST_VISIT })
  @IsOptional()
  @IsEnum(AppointmentType)
  appointmentType?: AppointmentType;

  @ApiPropertyOptional({ enum: BookingChannel, default: BookingChannel.FRONT_DESK })
  @IsOptional()
  @IsEnum(BookingChannel)
  bookingChannel?: BookingChannel;

  @ApiPropertyOptional({ example: 'Control de presión arterial' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateAppointmentDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiPropertyOptional({ example: '2026-12-21T09:40:00-05:00' })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-12-21T10:00:00-05:00' })
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional({ enum: AppointmentType })
  @IsOptional()
  @IsEnum(AppointmentType)
  appointmentType?: AppointmentType;

  @ApiPropertyOptional({ enum: BookingChannel })
  @IsOptional()
  @IsEnum(BookingChannel)
  bookingChannel?: BookingChannel;

  @ApiPropertyOptional({ example: 'Reprogramación solicitada por el paciente' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({
    description: 'Versión esperada para control de concurrencia optimista',
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class CancelAppointmentDto {
  @ApiProperty({ example: 'Paciente solicita reprogramar por viaje laboral' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}

export class CheckInAppointmentDto {
  @ApiPropertyOptional({ enum: QueuePriority, default: QueuePriority.NORMAL })
  @IsOptional()
  @IsEnum(QueuePriority)
  priority?: QueuePriority;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiPropertyOptional({ example: 'Paciente llegó puntual a recepción' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class ChangeAppointmentStatusDto {
  @ApiProperty({
    example: 'EN_CONSULTA',
    description: 'PROGRAMADA | EN_ESPERA | EN_CONSULTA | ATENDIDA | CANCELADA | NO_ASISTIO',
  })
  @IsString()
  @IsNotEmpty()
  status!: string;

  @ApiPropertyOptional({ example: 'Paciente llamado al consultorio 101' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;

  @ApiPropertyOptional({ enum: QueuePriority })
  @IsOptional()
  @IsEnum(QueuePriority)
  priority?: QueuePriority;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class QueryAppointmentsDto {
  @ApiPropertyOptional({ example: '2026-12-21', description: 'Fecha exacta (YYYY-MM-DD, Lima)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date debe tener formato YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional({ example: '2026-12-21' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dateFrom debe tener formato YYYY-MM-DD' })
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dateTo debe tener formato YYYY-MM-DD' })
  dateTo?: string;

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
  patientId?: string;

  @ApiPropertyOptional({ example: 'PROGRAMADA' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Buscar por código de cita, DNI, HC o nombre de paciente' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class QueryDailyAppointmentsDto {
  @ApiPropertyOptional({ example: '2026-12-21' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date debe tener formato YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class QueryWeeklyAppointmentsDto {
  @ApiPropertyOptional({
    example: '2026-12-21',
    description: 'Cualquier fecha de la semana o lunes',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'weekStart debe tener formato YYYY-MM-DD' })
  weekStart?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  specialtyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class QueryWaitingQueueDto {
  @ApiPropertyOptional({ example: '2026-12-21' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date debe tener formato YYYY-MM-DD' })
  date?: string;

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
}

export const WAITING_QUEUE_ACTIONS = [
  'CALL',
  'START_CONSULTATION',
  'COMPLETE',
  'SKIP',
  'CANCEL',
] as const;

export type WaitingQueueAction = (typeof WAITING_QUEUE_ACTIONS)[number];

export class UpdateWaitingQueueEntryDto {
  @ApiPropertyOptional({ enum: QueuePriority })
  @IsOptional()
  @IsEnum(QueuePriority)
  priority?: QueuePriority;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  consultingRoomId?: string;

  @ApiPropertyOptional({ enum: WAITING_QUEUE_ACTIONS })
  @IsOptional()
  @IsEnum(WAITING_QUEUE_ACTIONS)
  action?: WaitingQueueAction;

  @ApiPropertyOptional({ example: 'Llamado a consultorio 101' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
