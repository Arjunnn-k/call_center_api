import { IsString, IsOptional, IsObject, IsNumber } from 'class-validator';

export class UpdateCallWebhookDto {
  @IsOptional()
  @IsString()
  callId?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsNumber()
  duration?: number;

  @IsOptional()
  @IsString()
  transcript?: string;

  @IsOptional()
  @IsString()
  interested?: string;

  @IsOptional()
  @IsString()
  callback_date?: string;

  @IsOptional()
  @IsString()
  customer_name?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsObject()
  customData?: any; // Accept any custom fields from API tools
}
