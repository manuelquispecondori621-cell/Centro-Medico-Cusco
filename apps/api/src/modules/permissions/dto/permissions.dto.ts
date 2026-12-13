import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreatePermissionDto {
  @ApiProperty({ example: 'reports.export' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(100)
  @Matches(/^[a-z0-9_]+\.[a-z0-9_]+$/, {
    message: 'El código de permiso debe seguir el formato modulo.accion en minúsculas',
  })
  code!: string;

  @ApiProperty({ example: 'reports' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  module!: string;

  @ApiProperty({ example: 'export' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  action!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
