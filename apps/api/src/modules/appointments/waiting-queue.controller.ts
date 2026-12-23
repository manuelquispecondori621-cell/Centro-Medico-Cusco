import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { AppointmentsService } from './appointments.service';
import { QueryWaitingQueueDto, UpdateWaitingQueueEntryDto } from './dto/appointments.dto';

@ApiTags('Waiting Queue')
@ApiCookieAuth('clinica_sid')
@Controller('waiting-queue')
export class WaitingQueueController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @RequireAnyPermission('appointments.read', 'queue.manage')
  @ApiOperation({
    summary: 'Consultar cola de espera del día ordenada por prioridad y hora de llegada',
  })
  async listWaitingQueue(
    @Query() query: QueryWaitingQueueDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.appointmentsService.listWaitingQueue(query, actor);
  }

  @Patch(':id')
  @RequirePermissions('queue.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Gestionar turno en cola de espera (prioridad, llamado, ingreso a consulta, cierre)',
  })
  async updateWaitingQueueEntry(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateWaitingQueueEntryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.appointmentsService.updateWaitingQueueEntry(id, dto, actor, request);
  }
}
