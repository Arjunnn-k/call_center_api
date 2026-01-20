import {
  IsString,
  IsNotEmpty,
  IsArray,
  IsDateString,
  IsOptional,
  IsNumber,
  Min,
} from 'class-validator';

export class CreateBulkCallQueueDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsArray()
  @IsString({ each: true })
  contactIds: string[];

  @IsOptional()
  @IsNumber()
  conversationId?: number;

  @IsDateString()
  startTime: string;

  @IsDateString()
  endTime: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  callInterval?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxRetries?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  apiToolIds?: string[]; // Array of API tool IDs to execute for calls in this queue
}
