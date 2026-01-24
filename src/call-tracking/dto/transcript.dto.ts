import { IsString, IsOptional, IsBoolean, IsNumber, IsArray, ValidateNested, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';

export class TranscriptEntryDto {
  @IsEnum(['agent', 'customer'])
  speaker: 'agent' | 'customer';

  @IsString()
  text: string;

  @IsOptional()
  @IsBoolean()
  isFinal?: boolean;

  @IsOptional()
  @IsString()
  segmentId?: string;

  @IsOptional()
  @IsString()
  transcribedTrackId?: string;

  @IsOptional()
  @IsNumber()
  startTime?: number;

  @IsOptional()
  @IsNumber()
  endTime?: number;

  @IsOptional()
  metadata?: any;
}

export class TranscriptDto {
  @IsString()
  roomName: string;

  @IsString()
  phoneNumber: string;

  @IsEnum(['agent', 'customer'])
  speaker: 'agent' | 'customer';

  @IsString()
  text: string;

  @IsOptional()
  @IsBoolean()
  isFinal?: boolean;

  @IsOptional()
  metadata?: any;
}

export class TranscriptResponseDto {
  success: boolean;
  message: string;
  transcriptId?: string;
  timestamp: string;
}

export class BatchTranscriptDto {
  @IsString()
  roomName: string;

  @IsString()
  phoneNumber: string;

  @IsString()
  timestamp: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TranscriptEntryDto)
  transcripts: TranscriptEntryDto[];
}

export class LlmLogsDto {
  @IsString()
  roomName: string;

  @IsString()
  phoneNumber: string;

  @IsArray()
  logs: any[]; // you can refine this later

  @IsString()
  timestamp: string;
}

export class BatchTranscriptResponseDto {
  success: boolean;
  message: string;
  transcriptCount: number;
  timestamp: string;
}

// Simple DTO without complex validation
export class SimpleBatchTranscriptDto {
  roomName: string;
  phoneNumber: string;
  timestamp: string;
  transcripts: any[];
}
