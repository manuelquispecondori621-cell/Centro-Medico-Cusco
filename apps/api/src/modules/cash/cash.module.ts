import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ElectronicBillingModule } from '../electronic-billing/electronic-billing.module';
import { CashReportsService } from './cash-reports.service';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';

@Module({
  imports: [AuditModule, ElectronicBillingModule],
  controllers: [CashController],
  providers: [CashService, CashReportsService],
  exports: [CashService, CashReportsService],
})
export class CashModule {}
