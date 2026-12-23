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

  @ApiPropertyOptional({
    example: 'BCP Ahorros Soles: 285-XXXXXXXX-0-XX · CCI: 002-285-XXXXXXXXXXXX-XX · Yape/Plin: 984000000',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clinicBankAccounts?: string;

  @ApiPropertyOptional({
    example: 'Nota de Venta interna. Puede solicitar canje por comprobante electrónico en admisión.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clinicReceiptFooter?: string;

  @ApiPropertyOptional({ example: 'NV01' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  receiptSeriesNotaVenta?: string;

  @ApiPropertyOptional({ example: 'B001' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  receiptSeriesBoleta?: string;

  @ApiPropertyOptional({ example: 'F001' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  receiptSeriesFactura?: string;
}
