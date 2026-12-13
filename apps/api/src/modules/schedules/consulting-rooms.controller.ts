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
import { CurrentUser, RequireAnyPermission } from '../../common/security/security.decorators';
import {
  CreateConsultingRoomDto,
  UpdateConsultingRoomDto,
  UpdateStatusDto,
} from './dto/schedules.dto';
import { SchedulesService } from './schedules.service';

@ApiTags('Consulting Rooms')
@ApiCookieAuth('clinica_sid')
@Controller('consulting-rooms')
export class ConsultingRoomsController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Get()
  @RequireAnyPermission('doctors.read', 'schedules.manage', 'appointments.read')
  @ApiOperation({ summary: 'Listar consultorios físicos' })
  async list(@Query('isActive') isActive?: string) {
    const parsed = isActive === 'true' ? true : isActive === 'false' ? false : undefined;
    return this.schedulesService.listConsultingRooms(parsed);
  }

  @Post()
  @RequireAnyPermission('doctors.manage', 'schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear consultorio físico' })
  async create(
    @Body() dto: CreateConsultingRoomDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.createConsultingRoom(dto, actor, request);
  }

  @Patch(':id')
  @RequireAnyPermission('doctors.manage', 'schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Editar consultorio físico' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateConsultingRoomDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.updateConsultingRoom(id, dto, actor, request);
  }

  @Patch(':id/status')
  @RequireAnyPermission('doctors.manage', 'schedules.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Activar o desactivar consultorio físico' })
  async updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.schedulesService.updateConsultingRoomStatus(id, dto, actor, request);
  }
}
