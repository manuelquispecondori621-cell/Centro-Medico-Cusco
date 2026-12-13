import { Module } from '@nestjs/common';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { WaitingQueueController } from './waiting-queue.controller';

@Module({
  controllers: [AppointmentsController, WaitingQueueController],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
