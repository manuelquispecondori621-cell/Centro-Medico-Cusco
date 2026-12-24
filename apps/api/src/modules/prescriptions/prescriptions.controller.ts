import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { CreatePrescriptionDto, QueryPrescriptionsDto } from './dto/prescriptions.dto';
import { PrescriptionsService } from './prescriptions.service';

@ApiTags('Prescriptions')
@ApiCookieAuth('clinica_sid')
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get()
  @RequireAnyPermission('consultations.read', 'prescriptions.manage', 'pharmacy.dispense', 'payments.manage')
  @ApiOperation({ summary: 'Listar recetas médicas emitidas con filtros y paginación' })
  async listPrescriptions(
    @Query() query: QueryPrescriptionsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.prescriptionsService.listPrescriptions(query, actor);
  }

  @Post()
  @RequirePermissions('prescriptions.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Emitir receta médica conservando snapshot inmutable de los medicamentos y archivando PDF profesional',
  })
  async createPrescription(
    @Body() dto: CreatePrescriptionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.prescriptionsService.createPrescription(dto, actor, request);
  }

  @Get('by-consultation/:consultationId')
  @RequireAnyPermission('consultations.read', 'prescriptions.manage')
  @ApiOperation({ summary: 'Listar recetas emitidas en una consulta médica' })
  async listByConsultation(
    @Param('consultationId', new ParseUUIDPipe()) consultationId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.prescriptionsService.listByConsultation(consultationId, actor);
  }

  @Get(':id')
  @RequireAnyPermission('consultations.read', 'prescriptions.manage', 'pharmacy.dispense', 'payments.manage')
  @ApiOperation({ summary: 'Obtener detalle de una receta médica con snapshot inmutable' })
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.prescriptionsService.getById(id, actor);
  }

  @Post(':id/mark-paid')
  @RequireAnyPermission('payments.manage', 'cash.open_close')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Marcar receta como cobrada en Caja (habilita entrega en Farmacia)' })
  async markPaid(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.prescriptionsService.markPrescriptionPaid(id, actor, request);
  }

  @Post(':id/dispense')
  @RequirePermissions('pharmacy.dispense')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Marcar medicamentos de receta pagada como entregados en Farmacia' })
  async dispense(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('notes') notes: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.prescriptionsService.dispensePrescription(id, notes, actor, request);
  }

  @Get(':id/pdf')
  @RequireAnyPermission('consultations.read', 'prescriptions.manage', 'pharmacy.dispense', 'payments.manage')
  @ApiOperation({ summary: 'Descargar o visualizar el PDF profesional de la receta médica' })
  async getPdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.prescriptionsService.getPrescriptionPdf(
      id,
      actor,
      request,
    );
    const safeFilename = filename.replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }
}
