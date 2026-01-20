import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsBoolean,
  IsNumber,
  ValidateNested,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';

class RequestDto {
  @IsEnum(['GET', 'POST', 'PUT', 'DELETE'])
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';

  @IsString()
  @IsNotEmpty()
  urlTemplate: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;
}

export class CreateApiToolDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['call.start', 'call.end'])
  trigger: 'call.start' | 'call.end';

  @ValidateNested()
  @Type(() => RequestDto)
  request: RequestDto;

  @IsOptional()
  @IsObject()
  responseMapping?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  includeCallUrl?: boolean;

  @IsOptional()
  @IsBoolean()
  includeTranscript?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  timeout?: number;

  @IsOptional()
  @IsString()
  brand?: string;
}
