import { PartialType } from "@nestjs/mapped-types";
import { CreateConversationFlowDto } from "./create-conversation-flow.dto";

export class UpdateConversationFlowDto extends PartialType(
  CreateConversationFlowDto
) {}

