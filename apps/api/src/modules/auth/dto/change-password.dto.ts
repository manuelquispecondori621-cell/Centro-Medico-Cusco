import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const STRONG_PASSWORD_REGEX = /^.{6,128}$/;

export const STRONG_PASSWORD_MESSAGE = 'La contraseña debe tener al menos 6 caracteres';

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ description: STRONG_PASSWORD_MESSAGE })
  @IsString()
  @MinLength(6, { message: STRONG_PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  newPassword!: string;
}
