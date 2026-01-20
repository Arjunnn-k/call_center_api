import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApiToolsService } from './api-tools.service';
import { ApiToolsController } from './api-tools.controller';
import { LlmFieldExtractorService } from './llm-field-extractor.service';
import { ApiTool, ApiToolSchema } from '../entities/api-tool.entity';
import { Call, CallSchema } from '../entities/call.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ApiTool.name, schema: ApiToolSchema },
      { name: Call.name, schema: CallSchema },
    ]),
  ],
  controllers: [ApiToolsController],
  providers: [ApiToolsService, LlmFieldExtractorService],
  exports: [ApiToolsService], // Export so it can be used in AnalyticsModule
})
export class ApiToolsModule {}
