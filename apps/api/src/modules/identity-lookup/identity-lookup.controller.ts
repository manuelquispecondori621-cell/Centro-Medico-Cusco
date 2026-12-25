import { Controller, Get, Param } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequireAnyPermission } from '../../common/security/security.decorators';
import { IdentityLookupService } from './identity-lookup.service';

@ApiTags('Identity Lookup (RENIEC / SUNAT)')
@ApiCookieAuth('clinica_sid')
@Controller('lookup')
export class IdentityLookupController {
  constructor(private readonly identityLookupService: IdentityLookupService) {}

  @Get('dni/:dni')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @RequireAnyPermission(
    'patients.read',
    'patients.manage',
    'payments.manage',
    'cash.open_close',
    'appointments.read',
  )
  @ApiOperation({
    summary: 'Consultar DNI (local -> caché PostgreSQL -> RENIEC) con respuesta normalizada',
  })
  async lookupDni(@Param('dni') dni: string) {
    return this.identityLookupService.lookupDni(dni);
  }

  @Get('ruc/:ruc')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @RequireAnyPermission(
    'patients.read',
    'patients.manage',
    'payments.manage',
    'cash.open_close',
    'appointments.read',
  )
  @ApiOperation({
    summary: 'Consultar RUC (caché PostgreSQL -> SUNAT) con estado, condición y dirección fiscal',
  })
  async lookupRuc(@Param('ruc') ruc: string) {
    return this.identityLookupService.lookupRuc(ruc);
  }
}
