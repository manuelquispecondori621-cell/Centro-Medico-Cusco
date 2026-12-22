import {
  Body,
  Controller,
  Get,
  Param,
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
import { CurrentUser, RequireAnyPermission } from '../../common/security/security.decorators';
import { ClinicalCatalogsService } from './clinical-catalogs.service';
import {
  CreateProtocolDto,
  ImportCie10JsonDto,
  QueryAncillaryStudiesDto,
  QueryCie10Dto,
  QueryMedicationGroupsDto,
  QueryMedicationsDto,
  QueryProtocolsDto,
  UpsertMedicationDto,
} from './dto/clinical-catalogs.dto';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface UploadedCatalogFile {
  buffer: Buffer;
  originalname: string;
}

@ApiTags('Clinical Catalogs')
@ApiCookieAuth('clinica_sid')
@Controller('clinical-catalogs')
export class ClinicalCatalogsController {
  constructor(private readonly catalogsService: ClinicalCatalogsService) {}

  @Get('cie10')
  @RequireAnyPermission('consultations.read', 'consultations.write', 'ancillary_orders.read')
  @ApiOperation({ summary: 'Buscar diagnósticos en el catálogo CIE-10 por código o descripción' })
  async searchCie10(@Query() query: QueryCie10Dto) {
    return this.catalogsService.searchCie10(query);
  }

  @Post('cie10/import')
  @RequireAnyPermission('doctors.manage', 'consultations.write')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Importar catálogo CIE-10 desde Excel (.xlsx), CSV (.csv) o JSON' })
  async importCie10(
    @UploadedFile() file: UploadedCatalogFile | undefined,
    @Body() body: Partial<ImportCie10JsonDto>,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.catalogsService.importCie10(
      {
        ...(file ? { file: { buffer: file.buffer, originalname: file.originalname } } : {}),
        ...(body?.items ? { items: body.items } : {}),
      },
      actor,
      request,
    );
  }

  @Get('cie10/template.xlsx')
  @RequireAnyPermission('doctors.manage', 'consultations.write')
  @ApiOperation({ summary: 'Descargar plantilla Excel (.xlsx) para importación de CIE-10' })
  async downloadCie10Template(@Res() res: Response) {
    const buffer = await this.catalogsService.getCie10Template();
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla-cie10.xlsx"');
    res.send(buffer);
  }

  @Get('medications')
  @RequireAnyPermission('consultations.read', 'prescriptions.manage')
  @ApiOperation({ summary: 'Buscar medicamentos en el catálogo clínico importado' })
  async searchMedications(@Query() query: QueryMedicationsDto) {
    return this.catalogsService.searchMedications(query);
  }

  @Post('medications')
  @RequireAnyPermission('doctors.manage', 'prescriptions.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar o actualizar un medicamento en el catálogo' })
  async upsertMedication(
    @Body() dto: UpsertMedicationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.catalogsService.upsertMedication(dto, actor, request);
  }

  @Post('medications/import')
  @RequireAnyPermission('doctors.manage', 'prescriptions.manage')
  @ApiSecurity('csrf-token')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Importar catálogo de medicamentos desde archivo Excel (.xlsx)' })
  async importMedicationsExcel(
    @UploadedFile() file: UploadedCatalogFile | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.catalogsService.importMedicationsExcel(
      file ? { buffer: file.buffer, originalname: file.originalname } : undefined,
      actor,
      request,
    );
  }

  @Get('medications/template.xlsx')
  @RequireAnyPermission('doctors.manage', 'prescriptions.manage')
  @ApiOperation({ summary: 'Descargar plantilla Excel (.xlsx) para catálogo de medicamentos' })
  async downloadMedicationsTemplate(@Res() res: Response) {
    const buffer = await this.catalogsService.getMedicationsTemplate();
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla-medicamentos.xlsx"');
    res.send(buffer);
  }

  @Get('protocols')
  @RequireAnyPermission('consultations.read', 'consultations.write')
  @ApiOperation({ summary: 'Buscar protocolos de consulta por motivo de consulta o palabras clave' })
  async searchProtocols(@Query() query: QueryProtocolsDto) {
    return this.catalogsService.searchProtocols(query);
  }

  @Post('protocols')
  @RequireAnyPermission('consultations.write', 'doctors.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Guardar un protocolo de consulta personalizado para reutilizar' })
  async createProtocol(
    @Body() dto: CreateProtocolDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogsService.createProtocol(dto, actor);
  }

  @Post('protocols/:id/use')
  @RequireAnyPermission('consultations.write')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar uso de un protocolo clínico' })
  async markProtocolUsed(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.catalogsService.markProtocolUsed(id);
  }

  @Get('medication-groups')
  @RequireAnyPermission('consultations.read', 'prescriptions.manage')
  @ApiOperation({ summary: 'Listar o buscar grupos/esquemas de medicamentos (IRA, ITU, etc.)' })
  async searchMedicationGroups(@Query() query: QueryMedicationGroupsDto) {
    return this.catalogsService.searchMedicationGroups(query);
  }

  @Get('ancillary-studies')
  @RequireAnyPermission(
    'consultations.read',
    'ancillary_orders.read',
    'ancillary_orders.manage',
    'ancillary_results.write',
  )
  @ApiOperation({ summary: 'Catálogo de exámenes auxiliares por secciones y perfiles (paneles)' })
  async getAncillaryStudyCatalog(@Query() query: QueryAncillaryStudiesDto) {
    return this.catalogsService.getAncillaryStudyCatalog(query);
  }
}
