import {
  Body,
  Controller,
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
  CheckResourcePolicy,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { ConsultationsService } from './consultations.service';
import {
  CreateAddendumDto,
  CreateEvolutionNoteDto,
  CreateRectificationDto,
  FinalizeConsultationDto,
  QueryWorkbenchDto,
  SaveConsultationDraftDto,
  StartConsultationDto,
} from './dto/consultations.dto';

@ApiTags('Consultations')
@ApiCookieAuth('clinica_sid')
@Controller('consultations')
export class ConsultationsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get('workbench')
  @RequirePermissions('consultations.read')
  @ApiOperation({
    summary:
      'Bandeja diaria del médico: pacientes del día, citas pendientes, en espera, en consulta y atendidas',
  })
  async getWorkbench(
    @Query() query: QueryWorkbenchDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.consultationsService.getDoctorWorkbench(query, actor);
  }

  @Get('patient-history/:patientId')
  @RequireAnyPermission(
    'consultations.read',
    'patients.read',
    'appointments.read',
    'vital_signs.write',
    'ancillary_orders.read',
    'ancillary_results.read',
    'pharmacy.dispense',
    'payments.manage',
  )
  @ApiOperation({
    summary:
      'Historial clínico integral del paciente: alergias destacadas, antecedentes y atenciones anteriores',
  })
  async getPatientHistory(
    @Param('patientId', new ParseUUIDPipe()) patientId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.consultationsService.getPatientClinicalHistory(patientId, actor);
  }

  @Post()
  @RequirePermissions('consultations.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Iniciar o reabrir la consulta médica asociada a una cita' })
  async startConsultation(
    @Body() dto: StartConsultationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.startConsultation(dto, actor, request);
  }

  @Get(':id')
  @RequireAnyPermission(
    'consultations.read',
    'patients.read',
    'appointments.read',
    'vital_signs.write',
    'ancillary_orders.read',
    'ancillary_results.read',
    'pharmacy.dispense',
    'payments.manage',
  )
  @ApiOperation({
    summary:
      'Obtener detalle completo de una consulta, signos vitales, SOAP, diagnósticos y enmiendas',
  })
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.consultationsService.getConsultationById(id, actor);
  }

  @Patch(':id/draft')
  @RequirePermissions('consultations.write')
  @CheckResourcePolicy('CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Guardar borrador de consulta en curso (campos clínicos, SOAP, signos vitales, CIE-10)',
  })
  async saveDraft(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SaveConsultationDraftDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.saveDraft(id, dto, actor, request);
  }

  @Post(':id/evolution-notes')
  @RequirePermissions('consultations.write')
  @CheckResourcePolicy('CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Agregar nota de evolución cronológica durante la consulta en curso' })
  async addEvolutionNote(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateEvolutionNoteDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.addEvolutionNote(id, dto, actor, request);
  }

  @Post(':id/finalize')
  @RequirePermissions('consultations.sign')
  @CheckResourcePolicy('CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Finalizar y firmar la consulta atómicamente (guardando cambios finales para evitar pérdida de datos)',
  })
  async finalizeConsultation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: FinalizeConsultationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.finalizeConsultation(id, dto, actor, request);
  }

  @Post(':id/addenda')
  @RequirePermissions('consultations.write')
  @CheckResourcePolicy('CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Registrar una addenda formal sobre una consulta finalizada sin alterar el original',
  })
  async addAddendum(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateAddendumDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.addAddendum(id, dto, actor, request);
  }

  @Post(':id/rectifications')
  @RequirePermissions('consultations.write')
  @CheckResourcePolicy('CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Registrar una rectificación formal con motivo y snapshot previo sin sobrescribir la consulta firmada',
  })
  async addRectification(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateRectificationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.consultationsService.addRectification(id, dto, actor, request);
  }
}
