import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordHasherService } from './password-hasher.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, PasswordHasherService],
  exports: [AuthService, PasswordHasherService],
})
export class AuthModule {}
