import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsObject,
} from 'class-validator';

export class AddMessageDto {
  @IsString()
  @IsNotEmpty()
  callId: string;

  @IsObject()
  message: {
    from: 'user' | 'agent' | 'system';
    text: string;
    metadata?: {
      sentiment?: 'positive' | 'negative' | 'neutral';
      intent?: string;
      confidence?: number;
    };
  };
}
