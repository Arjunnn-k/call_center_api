import { IsString, IsNumber, IsObject, IsOptional, IsBoolean } from "class-validator";

export class CreateAgentInstructionsDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  conversationId?: number;

  @IsString()
  brand: string;

  @IsObject()
  instructions: any;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

