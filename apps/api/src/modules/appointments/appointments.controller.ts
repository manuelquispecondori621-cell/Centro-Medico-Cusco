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
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { AppointmentsService } from './appointments.service';
import {
  CancelAppointmentDto,
  ChangeAppointmentStatusDto,
  CheckInAppointmentDto,
  CreateAppointmentDto,
  CreateWalkInAttentionDto,
  QueryAppointmentsDto,
  QueryDailyAppointmentsDto,
  QueryWeeklyAppointmentsDto,
  UpdateAppointmentDto,
} from './dto/appointments.dto';

@ApiTags('Appointments')
@ApiCookieAuth('clinica_sid')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @RequirePermissions('appointments.read')
  @ApiOperation({
    summary: 'Listar citas médicas con filtros por fecha, rango, médico, especialidad y estado',
  })
  async listAppointments(
    @Query() query: QueryAppointmentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.listAppointments(query, actor);
  }

  @Get('daily')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas del día (calendario diario y resumen por estado)' })
  async getDailyAppointments(
    @Query() query: QueryDailyAppointmentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getDailyAppointments(query, actor);
  }

  @Get('weekly')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas de la semana (calendario semanal lunes a domingo)' })
  async getWeeklyAppointments(
    @Query() query: QueryWeeklyAppointmentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getWeeklyAppointments(query, actor);
  }

  @Get('by-doctor/:doctorId')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas filtradas por médico' })
  async getByDoctor(
    @Param('doctorId', new ParseUUIDPipe()) doctorId: string,
    @Query() query: QueryAppointmentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getAppointmentsByDoctor(doctorId, query, actor);
  }

  @Get('by-specialty/:specialtyId')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas filtradas por especialidad' })
  async getBySpecialty(
    @Param('specialtyId', new ParseUUIDPipe()) specialtyId: string,
    @Query() query: QueryAppointmentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getAppointmentsBySpecialty(specialtyId, query, actor);
  }

  @Get(':id')
  @RequirePermissions('appointments.read')
  @ApiOperation({
    summary: 'Consultar detalle completo de una cita, auditoría, historial de estados y wa.me',
  })
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getAppointmentById(id, actor);
  }

  @Get(':id/whatsapp-reminder')
  @RequirePermissions('appointments.read')
  @ApiOperation({
    summary:
      'Preparar enlace manual wa.me de recordatorio por WhatsApp (sin envío automático simulado)',
  })
  async getWhatsappReminder(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.getWhatsappReminder(id, actor);
  }

  @Post('walk-in')
  @RequirePermissions('appointments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Atención rápida en 1 clic (walk-in): registra paciente si es nuevo, genera atención sin horario rígido, hace check-in inmediato y habilita PDF de HC en blanco',
  })
  async createWalkInAttention(
    @Body() dto: CreateWalkInAttentionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.createWalkInAttention(dto, actor, request);
  }

  @Get(':id/blank-record-pdf')
  @RequireAnyPermission(
    'appointments.read',
    'queue.manage',
    'patients.read',
    'consultations.read',
    'vital_signs.write',
    'pharmacy.dispense',
    'payments.manage',
    'ancillary_orders.read',
  )
  @ApiOperation({
    summary:
      'Generar PDF A4 de Historia Clínica en blanco (logo + 4 datos mínimos: Paciente, Especialidad, DNI y Sexo)',
  })
  async getBlankRecordPdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.appointmentsService.generateBlankRecordPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Get(':id/blank-prescription-pdf')
  @RequireAnyPermission(
    'appointments.read',
    'queue.manage',
    'patients.read',
    'consultations.read',
    'vital_signs.write',
    'pharmacy.dispense',
    'payments.manage',
    'ancillary_orders.read',
  )
  @ApiOperation({
    summary: 'Generar PDF A4 de Receta Médica en blanco (para llenar a mano con datos del paciente)',
  })
  async getBlankPrescriptionPdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.appointmentsService.generateBlankPrescriptionPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Get('patient/:patientId/blank-record-pdf')
  @RequireAnyPermission(
    'appointments.read',
    'queue.manage',
    'patients.read',
    'consultations.read',
    'vital_signs.write',
    'pharmacy.dispense',
    'payments.manage',
    'ancillary_orders.read',
  )
  @ApiOperation({
    summary: 'Generar PDF A4 de Historia Clínica en blanco directamente desde el ID del paciente',
  })
  async getPatientBlankRecordPdf(
    @Param('patientId', new ParseUUIDPipe()) patientId: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.appointmentsService.generatePatientBlankRecordPdf(patientId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Get('patient/:patientId/blank-prescription-pdf')
  @RequireAnyPermission(
    'appointments.read',
    'queue.manage',
    'patients.read',
    'consultations.read',
    'vital_signs.write',
    'pharmacy.dispense',
    'payments.manage',
    'ancillary_orders.read',
  )
  @ApiOperation({
    summary: 'Generar PDF A4 de Receta Médica en blanco directamente desde el ID del paciente',
  })
  async getPatientBlankPrescriptionPdf(
    @Param('patientId', new ParseUUIDPipe()) patientId: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.appointmentsService.generatePatientBlankPrescriptionPdf(patientId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Post()
  @RequirePermissions('appointments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Crear cita médica con transacción PostgreSQL, bloqueo anti-doble reserva y validación de horario',
  })
  async createAppointment(
    @Body() dto: CreateAppointmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.createAppointment(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('appointments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Modificar o reprogramar una cita médica con control de concurrencia y validación',
  })
  async updateAppointment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAppointmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.updateAppointment(id, dto, actor, request);
  }

  @Post(':id/cancel')
  @RequirePermissions('appointments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Cancelar una cita médica con motivo obligatorio' })
  async cancelAppointment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelAppointmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.cancelAppointment(id, dto, actor, request);
  }

  @Post(':id/check-in')
  @RequireAnyPermission('appointments.manage', 'queue.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Registrar llegada del paciente (PROGRAMADA -> EN_ESPERA) e ingresar a cola de espera',
  })
  async checkInAppointment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CheckInAppointmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.checkInAppointment(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequireAnyPermission('appointments.manage', 'queue.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Cambiar estado de la cita validando máquina de estados y registrando historial',
  })
  async changeStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeAppointmentStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.changeAppointmentStatus(id, dto, actor, request);
  }
}
