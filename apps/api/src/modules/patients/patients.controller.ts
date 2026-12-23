import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreatePatientAllergyDto,
  CreatePatientContactDto,
  CreatePatientDto,
  CreatePatientMedicalHistoryDto,
  QueryPatientsDto,
  UpdatePatientDto,
  UpdatePatientStatusDto,
} from './dto/patients.dto';
import { PatientsService } from './patients.service';

@ApiTags('Patients')
@ApiCookieAuth('clinica_sid')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @RequirePermissions('patients.read')
  @ApiOperation({
    summary: 'Buscar pacientes por DNI, CE, nombres, apellidos o número de historia clínica',
  })
  async list(
    @Query() query: QueryPatientsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.patientsService.list(query, actor);
  }

  @Get(':id')
  @RequirePermissions('patients.read')
  @ApiOperation({
    summary:
      'Obtener ficha completa del paciente (edad calculada, contacto de emergencia, alergias, antecedentes)',
  })
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.patientsService.getById(id, actor);
  }

  @Post()
  @RequirePermissions('patients.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Registrar paciente validando DNI/CE y evitando duplicados en PostgreSQL',
  })
  async create(
    @Body() dto: CreatePatientDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.create(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('patients.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Editar datos demográficos, contacto, WhatsApp o identificación' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePatientDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.update(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequirePermissions('patients.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Activar o desactivar un paciente' })
  async updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePatientStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.updateStatus(id, dto, actor, request);
  }

  @Post(':id/contacts')
  @RequirePermissions('patients.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Agregar contacto de emergencia o representante legal' })
  async addContact(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreatePatientContactDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.addContact(id, dto, actor, request);
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('patients.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Eliminar lógicamente un contacto de emergencia' })
  async removeContact(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.removeContact(id, contactId, actor, request);
  }

  @Post(':id/allergies')
  @RequireAnyPermission('patients.manage', 'consultations.write', 'vital_signs.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar alergia del paciente' })
  async addAllergy(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreatePatientAllergyDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.addAllergy(id, dto, actor, request);
  }

  @Delete(':id/allergies/:allergyId')
  @RequireAnyPermission('patients.manage', 'consultations.write', 'vital_signs.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Eliminar lógicamente una alergia del paciente' })
  async removeAllergy(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('allergyId', new ParseUUIDPipe()) allergyId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.removeAllergy(id, allergyId, actor, request);
  }

  @Post(':id/medical-histories')
  @RequireAnyPermission('patients.manage', 'consultations.write', 'vital_signs.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar antecedente personal o familiar (category = FAMILY)' })
  async addMedicalHistory(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreatePatientMedicalHistoryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.addMedicalHistory(id, dto, actor, request);
  }

  @Delete(':id/medical-histories/:historyId')
  @RequireAnyPermission('patients.manage', 'consultations.write', 'vital_signs.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Eliminar lógicamente un antecedente del paciente' })
  async removeMedicalHistory(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('historyId', new ParseUUIDPipe()) historyId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.patientsService.removeMedicalHistory(id, historyId, actor, request);
  }
}
