import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { IdentityLookupModule } from '../identity-lookup/identity-lookup.module';
import { BillingController } from './billing.controller';
import { ElectronicBillingService } from './electronic-billing.service';

@Module({
  imports: [AuditModule, IdentityLookupModule],
  controllers: [BillingController],
  providers: [ElectronicBillingService],
  exports: [ElectronicBillingService],
})
export class ElectronicBillingModule {}
