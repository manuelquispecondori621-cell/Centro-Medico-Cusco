import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  AllowPasswordChangeRequired,
  CheckResourcePolicy,
  CurrentUser,
  Public,
  RequirePermissions,
  SkipCsrf,
} from '../../common/security/security.decorators';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { AdminIssueRecoveryDto, CompleteRecoveryDto, RequestRecoveryDto } from './dto/recovery.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('captcha')
  @Public()
  @SkipCsrf()
  @ApiOperation({ summary: 'Generar captcha matemático simple para verificar que no es un robot' })
  getLoginCaptcha() {
    return this.authService.generateLoginCaptcha();
  }

  @Post('login')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Iniciar sesión mediante cookie HttpOnly y emitir token CSRF' })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.login(dto, request, response);
  }

  @Get('me')
  @AllowPasswordChangeRequired()
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({
    summary: 'Obtener perfil autenticado, roles y permisos efectivos desde PostgreSQL',
  })
  me(@CurrentUser() principal: AuthenticatedPrincipal) {
    return {
      user: {
        id: principal.userId,
        username: principal.username,
        email: principal.email,
        firstName: principal.firstName,
        lastName: principal.lastName,
        status: principal.status,
        mustChangePassword: principal.mustChangePassword,
        roles: principal.roles,
        permissions: principal.permissions,
        doctorId: principal.doctorId,
      },
      sessionId: principal.sessionId,
    };
  }

  @Get('csrf')
  @AllowPasswordChangeRequired()
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({ summary: 'Rotar y obtener el token CSRF vinculado a la sesión actual' })
  async csrf(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.rotateCsrfToken(principal, response);
  }

  @Post('logout')
  @AllowPasswordChangeRequired()
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Cerrar sesión actual y revocar registro en PostgreSQL' })
  async logout(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.logout(principal, request, response);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Cerrar todas las sesiones activas del usuario autenticado' })
  async logoutAll(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.logoutAll(principal, request, response);
  }

  @Get('sessions')
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({ summary: 'Listar sesiones propias del usuario autenticado' })
  async listOwnSessions(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.authService.listOwnSessions(principal);
  }

  @Delete('sessions/:sessionId')
  @CheckResourcePolicy('SESSION_OWNERSHIP_OR_ADMIN')
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Revocar una sesión específica (autorización por propiedad del recurso o ADMIN)',
  })
  async revokeSession(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.revokeSessionById(sessionId, principal, request, response);
  }

  @Post('change-password')
  @AllowPasswordChangeRequired()
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Cambiar contraseña actual con Argon2id y revocar otras sesiones' })
  async changePassword(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: ChangePasswordDto,
    @Req() request: Request,
  ) {
    return this.authService.changePassword(principal, dto, request);
  }

  @Post('recovery/request')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Solicitar recuperación local administrada de acceso' })
  async requestRecovery(@Body() dto: RequestRecoveryDto, @Req() request: Request) {
    return this.authService.requestLocalRecovery(dto, request);
  }

  @Get('recovery/requests')
  @RequirePermissions('users.recover')
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({ summary: 'Listar solicitudes de recuperación local (solo personal autorizado)' })
  async listRecoveryRequests() {
    return this.authService.listRecoveryRequests();
  }

  @Post('recovery/admin-issue')
  @RequirePermissions('users.recover')
  @CheckResourcePolicy('USER_NOT_SELF_MUTATION')
  @HttpCode(HttpStatus.CREATED)
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Emitir código temporal de un solo uso para recuperación presencial (sin conocer la contraseña final)',
  })
  async adminIssueRecovery(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: AdminIssueRecoveryDto,
    @Req() request: Request,
  ) {
    return this.authService.adminIssueLocalRecovery(principal, dto, request);
  }

  @Post('recovery/complete')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Completar recuperación local estableciendo nueva contraseña con el código de un solo uso',
  })
  async completeRecovery(@Body() dto: CompleteRecoveryDto, @Req() request: Request) {
    return this.authService.completeLocalRecovery(dto, request);
  }
}
