import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ResponseTemplatesService } from './response-templates.service';
import { ResponseTemplatesController } from './response-templates.controller';
import { CallinsightsIntegrationService } from './callinsights-integration.service';
import {
  ResponseTemplate,
  ResponseTemplateSchema,
} from '../schemas/response-template.schema';
import { Call, CallSchema } from '../entities/call.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ResponseTemplate.name, schema: ResponseTemplateSchema },
      { name: Call.name, schema: CallSchema },
    ]),
  ],
  controllers: [ResponseTemplatesController],
  providers: [ResponseTemplatesService, CallinsightsIntegrationService],
  exports: [ResponseTemplatesService, CallinsightsIntegrationService],
})
export class ResponseTemplatesModule {}
