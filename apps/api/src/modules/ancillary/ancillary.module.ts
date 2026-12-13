import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { AncillaryController } from './ancillary.controller';
import { AncillaryService } from './ancillary.service';

@Module({
  imports: [DocumentsModule],
  controllers: [AncillaryController],
  providers: [AncillaryService],
  exports: [AncillaryService],
})
export class AncillaryModule {}
