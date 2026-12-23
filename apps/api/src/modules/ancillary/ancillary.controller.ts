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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import type { UploadedBinaryFile } from '../documents/documents.service';
import { AncillaryService } from './ancillary.service';
import {
  AuthorizeAncillaryResultDto,
  ChangeAncillaryOrderStatusDto,
  CreateAncillaryOrderDto,
  CreateAncillaryResultDto,
  QueryAncillaryOrdersDto,
  UpdateAncillaryResultDto,
} from './dto/ancillary.dto';

@ApiTags('Ancillary (Laboratorio e Imágenes)')
@ApiCookieAuth('clinica_sid')
@Controller('ancillary')
export class AncillaryController {
  constructor(private readonly ancillaryService: AncillaryService) {}

  @Get('orders')
  @RequirePermissions('ancillary_orders.read')
  @ApiOperation({
    summary:
      'Bandeja de órdenes de Laboratorio, Ecografía, Radiografía y Otros con filtros por estado y tipo',
  })
  async listOrders(
    @Query() query: QueryAncillaryOrdersDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.ancillaryService.listOrders(query, actor);
  }

  @Post('orders')
  @RequirePermissions('ancillary_orders.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Emitir nueva orden de Laboratorio, Ecografía, Radiografía u Otros' })
  async createOrder(
    @Body() dto: CreateAncillaryOrderDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.createOrder(dto, actor, request);
  }

  @Get('orders/:id')
  @RequirePermissions('ancillary_orders.read')
  @ApiOperation({
    summary: 'Detalle de orden auxiliar con historial de estados, informes y documentos adjuntos',
  })
  async getOrderById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.ancillaryService.getOrderById(id, actor);
  }

  @Patch('orders/:id/status')
  @RequireAnyPermission('ancillary_orders.manage', 'ancillary_results.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar estado de una orden auxiliar registrando historial' })
  async changeOrderStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeAncillaryOrderStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.changeOrderStatus(id, dto, actor, request);
  }

  @Post('orders/:id/attachments')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: 100 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Adjuntar uno o múltiples archivos (PDF/JPG/JPEG/PNG) a una orden auxiliar',
  })
  async uploadOrderAttachments(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFiles() files: UploadedBinaryFile[],
    @Body('titlePrefix') titlePrefix: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.uploadOrderAttachments(id, files, titlePrefix, actor, request);
  }

  @Post('orders/:id/results')
  @RequireAnyPermission('ancillary_results.write', 'ancillary_results.validate')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Registrar informe y observaciones de resultado vinculado a paciente, atención y orden',
  })
  async createResult(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateAncillaryResultDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.createResult(id, dto, actor, request);
  }

  @Patch('results/:resultId')
  @RequireAnyPermission('ancillary_results.write', 'ancillary_results.validate')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar informe/observaciones de un resultado preliminar' })
  async updateResult(
    @Param('resultId', new ParseUUIDPipe()) resultId: string,
    @Body() dto: UpdateAncillaryResultDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.updateResult(resultId, dto, actor, request);
  }

  @Post('results/:resultId/attachments')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: 100 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Adjuntar múltiples documentos (PDF/JPG/JPEG/PNG) a un resultado auxiliar y su orden',
  })
  async uploadResultAttachments(
    @Param('resultId', new ParseUUIDPipe()) resultId: string,
    @UploadedFiles() files: UploadedBinaryFile[],
    @Body('titlePrefix') titlePrefix: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.uploadResultAttachments(
      resultId,
      files,
      titlePrefix,
      actor,
      request,
    );
  }

  @Post('results/:resultId/authorize')
  @RequirePermissions('ancillary_results.validate')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Autorizar y validar clínicamente un resultado para consulta desde Historia Clínica',
  })
  async authorizeResult(
    @Param('resultId', new ParseUUIDPipe()) resultId: string,
    @Body() dto: AuthorizeAncillaryResultDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.ancillaryService.authorizeResult(resultId, dto, actor, request);
  }

  @Get('patient/:patientId/authorized-results')
  @RequireAnyPermission('consultations.read', 'ancillary_results.read')
  @ApiOperation({
    summary: 'Consultar resultados auxiliares autorizados (FINAL_VALIDATED) de un paciente',
  })
  async getPatientAuthorizedResults(
    @Param('patientId', new ParseUUIDPipe()) patientId: string,
    @Query('consultationId') consultationId?: string,
  ) {
    return this.ancillaryService.getPatientAuthorizedResults(patientId, consultationId);
  }
}
