import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CheckResourcePolicy,
  CurrentUser,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { CreateRoleDto, UpdateRoleDto, UpdateRolePermissionsDto } from './dto/roles.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles')
@ApiCookieAuth('clinica_sid')
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Listar roles activos y sus permisos asociados' })
  async listRoles() {
    return this.rolesService.listRoles();
  }

  @Get(':id')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Obtener detalle de un rol y sus permisos' })
  async getRole(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.rolesService.getRoleById(id);
  }

  @Post()
  @RequirePermissions('roles.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear un nuevo rol personalizado' })
  async createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.rolesService.createRole(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('roles.manage')
  @CheckResourcePolicy('SYSTEM_ROLE_PROTECTION_POLICY')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar metadatos de un rol (protegiendo roles de sistema)' })
  async updateRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.rolesService.updateRole(id, dto, actor, request);
  }

  @Put(':id/permissions')
  @RequirePermissions('permissions.manage')
  @CheckResourcePolicy('SYSTEM_ROLE_PROTECTION_POLICY')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar los permisos asignados a un rol' })
  async updateRolePermissions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.rolesService.updateRolePermissions(id, dto, actor, request);
  }
}
