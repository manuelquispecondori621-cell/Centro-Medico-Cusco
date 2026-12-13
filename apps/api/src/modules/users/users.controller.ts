import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CheckResourcePolicy,
  CurrentUser,
  RequirePermissions,
} from '../../common/security/security.decorators';
import {
  AssignUserRolesDto,
  CreateUserDto,
  QueryUsersDto,
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiCookieAuth('clinica_sid')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Listar usuarios activos del sistema clínico' })
  async listUsers(@Query() query: QueryUsersDto) {
    return this.usersService.listUsers(query);
  }

  @Get(':id')
  @CheckResourcePolicy('USER_READ_SELF_OR_PERMISSION')
  @ApiOperation({
    summary: 'Obtener perfil de usuario (autorizado por propiedad del recurso o users.read)',
  })
  async getUser(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.getUserById(id);
  }

  @Post()
  @RequirePermissions('users.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear nuevo usuario con contraseña temporal Argon2id y roles' })
  async createUser(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.usersService.createUser(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('users.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar datos de perfil de un usuario' })
  async updateUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.usersService.updateUser(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequirePermissions('users.manage')
  @CheckResourcePolicy('USER_NOT_SELF_MUTATION')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Cambiar estado de usuario (ACTIVE/INACTIVE/LOCKED) revocando sesiones activas',
  })
  async updateUserStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.usersService.updateUserStatus(id, dto, actor, request);
  }

  @Delete(':id')
  @RequirePermissions('users.manage')
  @CheckResourcePolicy('USER_NOT_SELF_MUTATION')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Eliminación lógica de usuario y revocación de sesiones' })
  async deleteUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.usersService.softDeleteUser(id, actor, request);
  }

  @Put(':id/roles')
  @RequirePermissions('roles.assign')
  @CheckResourcePolicy('USER_ROLE_ASSIGNMENT_POLICY')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Asignar o reemplazar roles activos de un usuario' })
  async assignRoles(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignUserRolesDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.usersService.assignRoles(id, dto, actor, request);
  }

  @Get(':id/sessions')
  @CheckResourcePolicy('USER_SESSIONS_ACCESS')
  @ApiOperation({
    summary: 'Consultar sesiones de un usuario (propio o con permiso sessions.manage_any)',
  })
  async listUserSessions(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.listUserSessions(id);
  }
}
