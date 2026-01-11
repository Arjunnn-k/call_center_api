import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { CallQueueService } from './call-queue.service';
import { CallQueueController } from './call-queue.controller';
import { Call, CallSchema } from '../entities/call.entity';
import { Contact, ContactSchema } from '../entities/contact.entity';
import { LogMonitoringModule } from '../log-monitoring/log-monitoring.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
      { name: Contact.name, schema: ContactSchema },
    ]),
    LogMonitoringModule,
  ],
  controllers: [CallQueueController],
  providers: [CallQueueService],
  exports: [CallQueueService],
})
export class CallQueueModule {}