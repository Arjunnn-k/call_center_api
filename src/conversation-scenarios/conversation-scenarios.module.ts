import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConversationScenariosService } from "./conversation-scenarios.service";
import { ConversationScenariosController } from "./conversation-scenarios.controller";
import {
  ConversationScenarios,
  ConversationScenariosSchema,
} from "../entities/conversation-scenarios.entity";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConversationScenarios.name, schema: ConversationScenariosSchema },
    ]),
  ],
  controllers: [ConversationScenariosController],
  providers: [ConversationScenariosService],
  exports: [ConversationScenariosService],
})
export class ConversationScenariosModule {}

