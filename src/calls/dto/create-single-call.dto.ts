import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsNumber,
  IsArray,
} from "class-validator";

export class CreateSingleCallDto {
  @IsString()
  @IsNotEmpty()
  contactId: string;

  @IsOptional()
  @IsNumber()
  conversationId?: number;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  apiToolIds?: string[]; // Array of API tool IDs to execute for this call
}
