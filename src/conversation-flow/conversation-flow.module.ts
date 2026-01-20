import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConversationFlowService } from "./conversation-flow.service";
import { ConversationFlowController } from "./conversation-flow.controller";
import {
  ConversationFlow,
  ConversationFlowSchema,
} from "../entities/conversation-flow.entity";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConversationFlow.name, schema: ConversationFlowSchema },
    ]),
  ],
  controllers: [ConversationFlowController],
  providers: [ConversationFlowService],
  exports: [ConversationFlowService],
})
export class ConversationFlowModule {}

