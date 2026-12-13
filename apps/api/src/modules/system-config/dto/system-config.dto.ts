import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export type ClinicTaglineVariant = 'tagline' | 'health' | 'custom';

export class UpdateSystemConfigDto {
  @ApiProperty({ example: 'Centro Médico Cusco' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  clinicName!: string;

  @ApiPropertyOptional({ example: 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  clinicSubtitle?: string;

  @ApiPropertyOptional({ enum: ['tagline', 'health', 'custom'], example: 'tagline' })
  @IsOptional()
  @IsIn(['tagline', 'health', 'custom'])
  clinicTaglineVariant?: ClinicTaglineVariant;

  @ApiPropertyOptional({ example: 'DESDE 2026' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  clinicEstablishedLabel?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @Matches(/^(\d{11})?$/, { message: 'El RUC debe contener 11 dígitos numéricos o quedar vacío' })
  clinicRuc?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clinicAddress?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  clinicPhone?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  clinicWhatsapp?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  clinicEmail?: string;
}
