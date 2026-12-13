import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { CurrentUser, RequirePermissions } from '../../common/security/security.decorators';
import { CreatePermissionDto } from './dto/permissions.dto';
import { PermissionsService } from './permissions.service';

@ApiTags('Permissions')
@ApiCookieAuth('clinica_sid')
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @RequirePermissions('permissions.read')
  @ApiQuery({ name: 'module', required: false })
  @ApiOperation({ summary: 'Listar catálogo de permisos registrados en PostgreSQL' })
  async listPermissions(@Query('module') moduleFilter?: string) {
    return this.permissionsService.listPermissions(moduleFilter);
  }

  @Post()
  @RequirePermissions('permissions.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar un nuevo permiso granular' })
  async createPermission(
    @Body() dto: CreatePermissionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.permissionsService.createPermission(dto, actor, request);
  }
}
