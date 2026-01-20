import { PartialType } from "@nestjs/mapped-types";
import { CreateAgentInstructionsDto } from "./create-agent-instructions.dto";

export class UpdateAgentInstructionsDto extends PartialType(
  CreateAgentInstructionsDto
) {}

