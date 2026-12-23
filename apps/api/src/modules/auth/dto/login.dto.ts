import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(60)
  username!: string;

  @ApiProperty({ example: 'cusco123' })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: 'ADMISION-PC-01' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  workstationName?: string;

  @ApiPropertyOptional({ description: 'Token HMAC devuelto por GET /api/v1/auth/captcha' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  captchaToken?: string;

  @ApiPropertyOptional({ example: '9', description: 'Respuesta numérica al reto anti-robot' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  captchaAnswer?: string;
}
