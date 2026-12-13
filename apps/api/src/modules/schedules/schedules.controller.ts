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
  CreateDoctorScheduleBatchDto,
  CreateDoctorScheduleDto,
  CreateHolidayDto,
  CreateScheduleExceptionDto,
  QueryAvailabilityDto,
  QueryExceptionsDto,
  QuerySchedulesDto,
  UpdateDoctorScheduleDto,
  UpdateHolidayDto,
} from './dto/schedules.dto';
import { SchedulesService } from './schedules.service';

@ApiTags('Schedules')
@ApiCookieAuth('clinica_sid')
@Controller('schedules')
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Get()
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar horarios médicos regulares y descansos' })
  async listSchedules(@Query() query: QuerySchedulesDto) {
    return this.schedulesService.listSchedules(query);
  }

  @Post()
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Crear horario médico con descanso opcional, validando solapamientos y asignaciones contradictorias',
  })
  async createSchedule(
    @Body() dto: CreateDoctorScheduleDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.createSchedule(dto, actor, request);
  }

  @Post('batch')
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Crear horarios médicos para múltiples días de la semana en una sola operación atómica',
  })
  async createScheduleBatch(
    @Body() dto: CreateDoctorScheduleBatchDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.createScheduleBatch(dto, actor, request);
  }

  @Patch(':id')
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Editar horario médico regular o descanso' })
  async updateSchedule(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDoctorScheduleDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.updateSchedule(id, dto, actor, request);
  }

  @Delete(':id')
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Desactivar horario médico' })
  async deactivateSchedule(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.deactivateSchedule(id, actor, request);
  }

  @Get('exceptions')
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar excepciones, descansos médicos y bloqueos temporales' })
  async listExceptions(@Query() query: QueryExceptionsDto) {
    return this.schedulesService.listExceptions(query);
  }

  @Post('exceptions')
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Registrar bloqueo temporal, vacaciones, descanso médico o turno extra',
  })
  async createException(
    @Body() dto: CreateScheduleExceptionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.createException(dto, actor, request);
  }

  @Patch('exceptions/:id/deactivate')
  @RequirePermissions('schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Desactivar una excepción o bloqueo temporal' })
  async deactivateException(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.deactivateException(id, actor, request);
  }

  @Get('holidays')
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar feriados registrados en la clínica' })
  async listHolidays(@Query('isActive') isActive?: string) {
    const parsed = isActive === 'true' ? true : isActive === 'false' ? false : undefined;
    return this.schedulesService.listHolidays(parsed);
  }

  @Post('holidays')
  @RequireAnyPermission('doctors.manage', 'schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar un feriado nacional o institucional' })
  async createHoliday(
    @Body() dto: CreateHolidayDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.createHoliday(dto, actor, request);
  }

  @Patch('holidays/:id')
  @RequireAnyPermission('doctors.manage', 'schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar o activar/desactivar un feriado' })
  async updateHoliday(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateHolidayDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.updateHoliday(id, dto, actor, request);
  }

  @Get('availability')
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({
    summary:
      'Calcular disponibilidad diaria efectiva (horarios, descansos, feriados, bloqueos y citas)',
  })
  async getDailyAvailability(@Query() query: QueryAvailabilityDto) {
    return this.schedulesService.getDailyAvailability(query);
  }
}
