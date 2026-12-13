import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { CurrentUser, RequirePermissions } from '../../common/security/security.decorators';
import { DocumentsService, type UploadedBinaryFile } from './documents.service';
import {
  DeleteDocumentDto,
  LinkDocumentRelationDto,
  QueryDocumentsDto,
  UploadDocumentDto,
  UploadDocumentVersionDto,
} from './dto/documents.dto';

@ApiTags('Documents')
@ApiCookieAuth('clinica_sid')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Listar documentos clínicos privados autorizados para el usuario' })
  async listDocuments(
    @Query() query: QueryDocumentsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.documentsService.listDocuments(query, actor);
  }

  @Post('upload')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024 } }))
  @ApiOperation({
    summary:
      'Cargar documento privado en MinIO (PDF/JPG/JPEG/PNG) con validación binaria real, SHA-256 y relaciones PostgreSQL',
  })
  async uploadDocument(
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @Body() dto: UploadDocumentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.uploadDocument(file, dto, actor, request);
  }

  @Get(':id')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Obtener metadatos, versiones y relaciones de un documento privado' })
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.getDocumentById(id, actor, request);
  }

  @Post(':id/versions')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Subir nueva versión inmutable de un documento existente' })
  async uploadVersion(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @Body() dto: UploadDocumentVersionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.uploadNewVersion(id, file, dto, actor, request);
  }

  @Get(':id/verify-integrity')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Verificar integridad SHA-256 del archivo en MinIO contra PostgreSQL' })
  async verifyIntegrity(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.verifyIntegrity(id, actor, request);
  }

  @Get(':id/download')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Descarga autorizada de la versión vigente del documento privado' })
  async downloadLatest(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res() res: Response,
  ) {
    const result = await this.documentsService.downloadDocument(id, undefined, actor, request);
    const safeFilename = result.filename.replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('Content-Length', String(result.buffer.length));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-File-SHA256', result.checksumSha256);
    res.send(result.buffer);
  }

  @Get(':id/versions/:versionNumber/download')
  @RequirePermissions('documents.read')
  @ApiOperation({
    summary: 'Descarga autorizada de una versión histórica específica del documento',
  })
  async downloadVersion(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
    @Res() res: Response,
  ) {
    const result = await this.documentsService.downloadDocument(id, versionNumber, actor, request);
    const safeFilename = result.filename.replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('Content-Length', String(result.buffer.length));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-File-SHA256', result.checksumSha256);
    res.send(result.buffer);
  }

  @Post(':id/relations')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Relacionar un documento existente con una orden, resultado o atención',
  })
  async linkRelation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: LinkDocumentRelationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.linkRelation(id, dto, actor, request);
  }

  @Delete(':id')
  @RequirePermissions('documents.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Eliminación lógica de documento (protege recetas y resultados ya autorizados)',
  })
  async logicalDelete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DeleteDocumentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.documentsService.logicalDeleteDocument(id, dto, actor, request);
  }
}
