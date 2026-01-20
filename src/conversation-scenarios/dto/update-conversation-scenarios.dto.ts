import { PartialType } from "@nestjs/mapped-types";
import { CreateConversationScenariosDto } from "./create-conversation-scenarios.dto";

export class UpdateConversationScenariosDto extends PartialType(
  CreateConversationScenariosDto
) {}

