import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AgentInstructionsService } from "./agent-instructions.service";
import { AgentInstructionsController } from "./agent-instructions.controller";
import {
  AgentInstructions,
  AgentInstructionsSchema,
} from "../entities/agent-instructions.entity";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AgentInstructions.name, schema: AgentInstructionsSchema },
    ]),
  ],
  controllers: [AgentInstructionsController],
  providers: [AgentInstructionsService],
  exports: [AgentInstructionsService],
})
export class AgentInstructionsModule {}

