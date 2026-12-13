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
  CreateDoctorDto,
  QueryDoctorsDto,
  UpdateDoctorDto,
  UpdateDoctorSpecialtiesDto,
  UpdateDoctorStatusDto,
} from './dto/doctors.dto';
import { DoctorsService } from './doctors.service';

@ApiTags('Doctors')
@ApiCookieAuth('clinica_sid')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get()
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar médicos con filtro por código corto, CMP, RNE o especialidad' })
  async list(@Query() query: QueryDoctorsDto) {
    return this.doctorsService.list(query);
  }

  @Get(':id')
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Obtener detalle completo de un médico' })
  async getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.doctorsService.getById(id);
  }

  @Post()
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Registrar médico con código corto único (no sustituye autenticación), CMP, RNE, firma y especialidades',
  })
  async create(
    @Body() dto: CreateDoctorDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.doctorsService.create(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar datos profesionales y de contacto del médico' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDoctorDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.doctorsService.update(id, dto, actor, request);
  }

  @Put(':id/specialties')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar especialidades asignadas a un médico' })
  async updateSpecialties(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDoctorSpecialtiesDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.doctorsService.updateSpecialties(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequirePermissions('doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Activar o desactivar un médico' })
  async updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDoctorStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.doctorsService.updateStatus(id, dto, actor, request);
  }
}
