import { Module } from '@nestjs/common';
import { ConsultingRoomsController } from './consulting-rooms.controller';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';

@Module({
  controllers: [SchedulesController, ConsultingRoomsController],
  providers: [SchedulesService],
  exports: [SchedulesService],
})
export class SchedulesModule {}
