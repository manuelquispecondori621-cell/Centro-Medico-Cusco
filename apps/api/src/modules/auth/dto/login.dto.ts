import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiProperty({ example: 'ChangeMeOnFirstLogin!2026' })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: 'ADMISION-PC-01' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  workstationName?: string;
}
