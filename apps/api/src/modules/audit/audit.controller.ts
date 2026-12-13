import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/security/security.decorators';
import { AuditService } from './audit.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

@ApiTags('Audit')
@ApiCookieAuth('clinica_sid')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions('audit.read')
  @ApiOperation({ summary: 'Consultar bitácora inmutable de auditoría con filtros y paginación' })
  async listAuditLogs(@Query() query: QueryAuditLogsDto) {
    return this.auditService.findMany({
      ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
      ...(query.entityName ? { entityName: query.entityName } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.outcome ? { outcome: query.outcome } : {}),
      ...(query.from ? { from: new Date(query.from) } : {}),
      ...(query.to ? { to: new Date(query.to) } : {}),
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(':id')
  @RequirePermissions('audit.read')
  @ApiOperation({ summary: 'Consultar detalle de un registro de auditoría' })
  async getAuditLog(@Param('id', new ParseUUIDPipe()) id: string) {
    const entry = await this.auditService.findById(id);
    if (!entry) {
      throw new NotFoundException('Registro de auditoría no encontrado');
    }
    return entry;
  }
}
