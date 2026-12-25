import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/security/security.decorators';
import { ElectronicBillingService } from './electronic-billing.service';

@ApiTags('Electronic Billing & Integrations Diagnostics')
@ApiCookieAuth('clinica_sid')
@Controller('billing')
export class BillingController {
  constructor(private readonly electronicBillingService: ElectronicBillingService) {}

  @Get('status')
  @RequirePermissions('users.manage')
  @ApiOperation({
    summary:
      'Diagnóstico seguro (sin exponer tokens) del estado de RENIEC/SUNAT y Facturación Electrónica',
  })
  getStatus() {
    return this.electronicBillingService.getDiagnosticStatus();
  }
}
