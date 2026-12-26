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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  SkipCsrf,
} from '../../common/security/security.decorators';
import {
  SupportService,
  type CreateSupportTicketInput,
  type UpdateSupportTicketInput,
  type UploadedSupportFile,
} from './support.service';

@ApiTags('Support Tickets')
@Controller('support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('tickets')
  @Public()
  @SkipCsrf()
  @Throttle({ auth: { ttl: 60_000, limit: 15 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('screenshot', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Enviar reporte de fallo o incidencia a soporte técnico con captura de pantalla opcional',
  })
  async createTicket(
    @UploadedFile() screenshot: UploadedSupportFile | undefined,
    @Body() body: CreateSupportTicketInput,
    @Req() request: Request,
  ) {
    return this.supportService.createTicket(body, screenshot, request);
  }

  @Get('tickets/mine')
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({ summary: 'Listar mis reportes enviados a soporte' })
  async listMyTickets(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.supportService.listMyTickets(actor);
  }

  @Get('tickets')
  @ApiCookieAuth('clinica_sid')
  @RequireAnyPermission('audit.read', 'users.manage', 'users.read')
  @ApiOperation({ summary: 'Listar todos los reportes de soporte técnico (Administrador)' })
  async listTickets(@Query('status') status?: string, @Query('search') search?: string) {
    return this.supportService.listTickets({ status, search });
  }

  @Get('tickets/:id/screenshot')
  @ApiCookieAuth('clinica_sid')
  @ApiOperation({ summary: 'Ver o descargar la captura de pantalla adjunta de un ticket de soporte' })
  async getScreenshot(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res() res: Response,
  ) {
    const { buffer, mimeType, filename } = await this.supportService.getScreenshot(id, actor);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Patch('tickets/:id')
  @ApiCookieAuth('clinica_sid')
  @ApiSecurity('csrf-token')
  @RequireAnyPermission('audit.read', 'users.manage')
  @ApiOperation({ summary: 'Actualizar estado y notas de respuesta de un ticket de soporte' })
  async updateTicket(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateSupportTicketInput,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.supportService.updateTicket(id, body, actor);
  }
}
