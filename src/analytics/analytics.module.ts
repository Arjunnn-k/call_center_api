import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { TranscriptionService } from './transcription.service';
import { ChatGPTAnalysisService } from './chatgpt-analysis.service';
import { Call, CallSchema } from '../entities/call.entity';
import { ApiToolsModule } from '../api-tools/api-tools.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Call.name, schema: CallSchema },
    ]),
    ConfigModule,
    ApiToolsModule,
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, TranscriptionService, ChatGPTAnalysisService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
