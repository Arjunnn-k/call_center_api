import { IsString, IsNumber, IsObject, IsOptional, IsBoolean } from "class-validator";

export class CreateImportantRulesDto {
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
  rules: any;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

