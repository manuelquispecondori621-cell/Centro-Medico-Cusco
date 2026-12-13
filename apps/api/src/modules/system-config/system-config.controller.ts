import { Body, Controller, Get, Put, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { CurrentUser, RequirePermissions } from '../../common/security/security.decorators';
import { UpdateSystemConfigDto } from './dto/system-config.dto';
import { SystemConfigService } from './system-config.service';

@ApiTags('System Configuration')
@ApiCookieAuth('clinica_sid')
@Controller('system-config')
export class SystemConfigController {
  constructor(private readonly systemConfigService: SystemConfigService) {}

  @Get()
  @ApiOperation({
    summary: 'Obtener configuración institucional y regional vigente desde PostgreSQL',
  })
  async getConfig() {
    return this.systemConfigService.getConfig();
  }

  @Put()
  @RequirePermissions('users.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Actualizar identidad institucional de la clínica (reflejada en panel y recetas PDF)',
  })
  async updateConfig(
    @Body() dto: UpdateSystemConfigDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.systemConfigService.updateConfig(dto, actor, request);
  }
}
