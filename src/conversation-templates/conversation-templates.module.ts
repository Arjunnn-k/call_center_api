import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConversationTemplatesService } from './conversation-templates.service';
import { ConversationTemplatesController } from './conversation-templates.controller';
import {
  ConversationTemplate,
  ConversationTemplateSchema,
} from '../schemas/conversation.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConversationTemplate.name, schema: ConversationTemplateSchema },
    ]),
  ],
  controllers: [ConversationTemplatesController],
  providers: [ConversationTemplatesService],
  exports: [ConversationTemplatesService],
})
export class ConversationTemplatesModule {}
