import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsNumber,
  IsEnum,
  IsObject,
} from 'class-validator';

export class CreateConversationDto {
  @IsOptional()
  @IsString()
  callId?: string;

  @IsOptional()
  @IsArray()
  messages?: Array<{
    id: string;
    from: 'user' | 'agent' | 'system';
    text: string;
    timestamp: Date;
    metadata?: {
      sentiment?: 'positive' | 'negative' | 'neutral';
      intent?: string;
      confidence?: number;
    };
  }>;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keyPoints?: string[];

  @IsOptional()
  @IsEnum(['positive', 'negative', 'neutral'])
  sentiment?: string;

  @IsNumber()
  duration: number;
}
