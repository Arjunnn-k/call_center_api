import { PartialType } from "@nestjs/mapped-types";
import { CreateImportantRulesDto } from "./create-important-rules.dto";

export class UpdateImportantRulesDto extends PartialType(
  CreateImportantRulesDto
) {}

