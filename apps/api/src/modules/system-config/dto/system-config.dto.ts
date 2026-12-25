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
export type ElectronicBillingModeSetting = 'INTERNAL' | 'TEST' | 'PRODUCTION';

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

  @ApiPropertyOptional({ example: 'CENTRO MEDICO CUSCO S.A.C.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clinicLegalName?: string;

  @ApiPropertyOptional({ example: 'Centro Médico Cusco' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clinicTradeName?: string;

  @ApiPropertyOptional({ example: '080101' })
  @IsOptional()
  @IsString()
  @Matches(/^(\d{6})?$/, { message: 'El UBIGEO debe tener 6 dígitos o quedar vacío' })
  clinicUbigeo?: string;

  @ApiPropertyOptional({ enum: ['INTERNAL', 'TEST', 'PRODUCTION'] })
  @IsOptional()
  @IsIn(['INTERNAL', 'TEST', 'PRODUCTION'])
  electronicBillingMode?: ElectronicBillingModeSetting;

  @ApiPropertyOptional({ example: 'promedicon' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  electronicBillingProvider?: string;

  @ApiPropertyOptional({ example: 'https://promedicon.cash/facturacionv9/api' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  electronicBillingBaseUrl?: string;

  @ApiPropertyOptional({ example: '70' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  electronicBillingBranchId?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  electronicBillingSellerUserId?: string;

  @ApiPropertyOptional({ example: 'false' })
  @IsOptional()
  @IsIn(['true', 'false'])
  electronicBillingSendNotaVenta?: 'true' | 'false';
}
