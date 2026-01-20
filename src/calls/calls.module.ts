import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CallsService } from './calls.service';
import { CallsController } from './calls.controller';
import { CallQueuesController } from './call-queues.controller';
import { Call, CallSchema } from '../entities/call.entity';
import { CallQueue, CallQueueSchema } from '../entities/call-queue.entity';
import { Contact, ContactSchema } from '../entities/contact.entity';
import { AppSettingsModule } from '../app-settings/app-settings.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
      { name: CallQueue.name, schema: CallQueueSchema },
      { name: Contact.name, schema: ContactSchema },
    ]),
    AppSettingsModule,
  ],
  controllers: [CallsController, CallQueuesController],
  providers: [CallsService],
  exports: [CallsService],
})
export class CallsModule {}
