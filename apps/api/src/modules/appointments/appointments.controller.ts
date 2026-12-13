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
  async listAppointments(@Query() query: QueryAppointmentsDto) {
    return this.appointmentsService.listAppointments(query);
  }

  @Get('daily')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas del día (calendario diario y resumen por estado)' })
  async getDailyAppointments(@Query() query: QueryDailyAppointmentsDto) {
    return this.appointmentsService.getDailyAppointments(query);
  }

  @Get('weekly')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas de la semana (calendario semanal lunes a domingo)' })
  async getWeeklyAppointments(@Query() query: QueryWeeklyAppointmentsDto) {
    return this.appointmentsService.getWeeklyAppointments(query);
  }

  @Get('by-doctor/:doctorId')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas filtradas por médico' })
  async getByDoctor(
    @Param('doctorId', new ParseUUIDPipe()) doctorId: string,
    @Query() query: QueryAppointmentsDto,
  ) {
    return this.appointmentsService.getAppointmentsByDoctor(doctorId, query);
  }

  @Get('by-specialty/:specialtyId')
  @RequirePermissions('appointments.read')
  @ApiOperation({ summary: 'Consultar citas filtradas por especialidad' })
  async getBySpecialty(
    @Param('specialtyId', new ParseUUIDPipe()) specialtyId: string,
    @Query() query: QueryAppointmentsDto,
  ) {
    return this.appointmentsService.getAppointmentsBySpecialty(specialtyId, query);
  }

  @Get(':id')
  @RequirePermissions('appointments.read')
  @ApiOperation({
    summary: 'Consultar detalle completo de una cita, auditoría, historial de estados y wa.me',
  })
  async getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointmentsService.getAppointmentById(id);
  }

  @Get(':id/whatsapp-reminder')
  @RequirePermissions('appointments.read')
  @ApiOperation({
    summary:
      'Preparar enlace manual wa.me de recordatorio por WhatsApp (sin envío automático simulado)',
  })
  async getWhatsappReminder(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointmentsService.getWhatsappReminder(id);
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
