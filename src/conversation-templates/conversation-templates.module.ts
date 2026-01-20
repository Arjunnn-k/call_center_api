import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConversationTemplatesService } from "./conversation-templates.service";
import { ConversationTemplatesController } from "./conversation-templates.controller";
import {
  ConversationTemplate,
  ConversationTemplateSchema,
} from "../entities/conversation-template.entity";
import { AgentInstructionsModule } from "../agent-instructions/agent-instructions.module";
import { ResponseScriptsModule } from "../response-scripts/response-scripts.module";
import { ConversationFlowModule } from "../conversation-flow/conversation-flow.module";
import { ImportantRulesModule } from "../important-rules/important-rules.module";
import { ConversationScenariosModule } from "../conversation-scenarios/conversation-scenarios.module";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConversationTemplate.name, schema: ConversationTemplateSchema },
    ]),
    AgentInstructionsModule,
    ResponseScriptsModule,
    ConversationFlowModule,
    ImportantRulesModule,
    ConversationScenariosModule,
  ],
  controllers: [ConversationTemplatesController],
  providers: [ConversationTemplatesService],
  exports: [ConversationTemplatesService],
})
export class ConversationTemplatesModule {}
