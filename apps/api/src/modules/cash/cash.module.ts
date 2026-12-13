import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CashReportsService } from './cash-reports.service';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';

@Module({
  imports: [AuditModule],
  controllers: [CashController],
  providers: [CashService, CashReportsService],
  exports: [CashService, CashReportsService],
})
export class CashModule {}
