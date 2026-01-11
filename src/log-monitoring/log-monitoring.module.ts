import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LogMonitoringService } from './log-monitoring.service';
import { LiveLogsGateway } from './live-logs.gateway';
import { CallTrackingService } from '../call-tracking/call-tracking.service';
import { Call, CallSchema } from '../entities/call.entity';
import { CallStatusLog, CallStatusLogSchema } from '../entities/call-status-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
      { name: CallStatusLog.name, schema: CallStatusLogSchema },
    ]),
  ],
  providers: [LogMonitoringService, LiveLogsGateway, CallTrackingService],
  exports: [LogMonitoringService, LiveLogsGateway],
})
export class LogMonitoringModule {}