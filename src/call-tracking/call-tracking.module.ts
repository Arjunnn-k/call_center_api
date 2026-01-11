import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CallTrackingController } from './call-tracking.controller';
import { CallTrackingService } from './call-tracking.service';
import { Call, CallSchema } from '../entities/call.entity';
import { CallStatusLog, CallStatusLogSchema } from '../entities/call-status-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
      { name: CallStatusLog.name, schema: CallStatusLogSchema },
    ]),
  ],
  controllers: [CallTrackingController],
  providers: [CallTrackingService],
  exports: [CallTrackingService],
})
export class CallTrackingModule {}