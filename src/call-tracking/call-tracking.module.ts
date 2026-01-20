import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CallTrackingController } from './call-tracking.controller';
import { CallTrackingService } from './call-tracking.service';
import { Call, CallSchema } from '../entities/call.entity';
import { CallStatusLog, CallStatusLogSchema } from '../entities/call-status-log.entity';
import { ResponseTemplatesModule } from '../response-templates/response-templates.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ApiToolsModule } from '../api-tools/api-tools.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
      { name: CallStatusLog.name, schema: CallStatusLogSchema },
    ]),
    forwardRef(() => ResponseTemplatesModule),
    forwardRef(() => AnalyticsModule),
    forwardRef(() => ApiToolsModule),
  ],
  controllers: [CallTrackingController],
  providers: [CallTrackingService],
  exports: [CallTrackingService],
})
export class CallTrackingModule {}