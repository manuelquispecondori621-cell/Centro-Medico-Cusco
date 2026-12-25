import { Module } from '@nestjs/common';
import { IdentityLookupController } from './identity-lookup.controller';
import { IdentityLookupService } from './identity-lookup.service';

@Module({
  controllers: [IdentityLookupController],
  providers: [IdentityLookupService],
  exports: [IdentityLookupService],
})
export class IdentityLookupModule {}
