import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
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
import { STRONG_PASSWORD_MESSAGE, STRONG_PASSWORD_REGEX } from './change-password.dto';

export class RequestRecoveryDto {
  @ApiProperty({ example: 'medico.perez' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiProperty({ example: 'Olvido de contraseña en turno de consultorio' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;

  @ApiPropertyOptional({ example: 'CONSULTORIO-02' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  workstationName?: string;
}

export class AdminIssueRecoveryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ example: 'Validación presencial con DNI del colaborador en recepción' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;

  @ApiPropertyOptional({ default: 15, minimum: 5, maximum: 60 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(60)
  expiresInMinutes?: number;
}

export class CompleteRecoveryDto {
  @ApiProperty({ example: 'medico.perez' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiProperty({
    description: 'Código temporal de un solo uso entregado presencialmente por ADMIN',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(16)
  @MaxLength(128)
  recoveryCode!: string;

  @ApiProperty({ description: STRONG_PASSWORD_MESSAGE })
  @IsString()
  @MinLength(6, { message: STRONG_PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  newPassword!: string;
}
