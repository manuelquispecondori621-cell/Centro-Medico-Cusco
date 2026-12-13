import { Module } from '@nestjs/common';
import { ClinicalCatalogsController } from './clinical-catalogs.controller';
import { ClinicalCatalogsService } from './clinical-catalogs.service';

@Module({
  controllers: [ClinicalCatalogsController],
  providers: [ClinicalCatalogsService],
  exports: [ClinicalCatalogsService],
})
export class ClinicalCatalogsModule {}
