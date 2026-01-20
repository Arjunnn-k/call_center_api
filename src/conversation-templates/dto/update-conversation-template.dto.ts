import { PartialType } from "@nestjs/mapped-types";
import { CreateConversationTemplateDto } from "./create-conversation-template.dto";

export class UpdateConversationTemplateDto extends PartialType(
  CreateConversationTemplateDto
) {}

