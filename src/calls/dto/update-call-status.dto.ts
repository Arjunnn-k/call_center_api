import {
  IsOptional,
  IsString,
  IsEnum,
  IsNumber,
  IsObject,
  IsDateString,
} from 'class-validator';

export class UpdateCallStatusDto {
  @IsOptional()
  @IsEnum(['scheduled', 'in_progress', 'completed', 'failed', 'cancelled'])
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsObject()
  outcome?: {
    result?: string;
    followUpDate?: string;
    priority?: string;
  };

  @IsOptional()
  @IsString()
  recordingUrl?: string;

  @IsOptional()
  @IsString()
  s3Url?: string;

  @IsOptional()
  @IsNumber()
  duration?: number;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
