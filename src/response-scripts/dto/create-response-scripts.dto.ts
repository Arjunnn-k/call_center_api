import { IsString, IsNumber, IsObject, IsOptional, IsBoolean } from "class-validator";

export class CreateResponseScriptsDto {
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
  scripts: any;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

