import {
  Body,
  Controller,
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
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import {
  AssignSpecialtyDoctorsDto,
  CreateSpecialtyDto,
  QuerySpecialtiesDto,
  UpdateSpecialtyDto,
  UpdateSpecialtyStatusDto,
} from './dto/specialties.dto';
import { SpecialtiesService } from './specialties.service';

@ApiTags('Specialties')
@ApiCookieAuth('clinica_sid')
@Controller('specialties')
export class SpecialtiesController {
  constructor(private readonly specialtiesService: SpecialtiesService) {}

  @Get()
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar especialidades médicas y sus médicos activos' })
  async list(@Query() query: QuerySpecialtiesDto) {
    return this.specialtiesService.list(query);
  }

  @Get(':id')
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Consultar detalle de una especialidad y sus médicos' })
  async getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.specialtiesService.getById(id);
  }

  @Post()
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear una nueva especialidad médica' })
  async create(
    @Body() dto: CreateSpecialtyDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.specialtiesService.create(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Editar una especialidad médica' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSpecialtyDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.specialtiesService.update(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Activar o desactivar una especialidad médica' })
  async updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSpecialtyStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.specialtiesService.updateStatus(id, dto, actor, request);
  }

  @Put(':id/doctors')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Relacionar médicos a una especialidad' })
  async assignDoctors(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignSpecialtyDoctorsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.specialtiesService.assignDoctors(id, dto, actor, request);
  }
}
