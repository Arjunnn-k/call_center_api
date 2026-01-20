import { PartialType } from "@nestjs/mapped-types";
import { CreateResponseScriptsDto } from "./create-response-scripts.dto";

export class UpdateResponseScriptsDto extends PartialType(
  CreateResponseScriptsDto
) {}

