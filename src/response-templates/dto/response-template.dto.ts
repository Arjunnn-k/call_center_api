import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ResponseTemplateFieldDto {
  @IsString()
  name: string;

  @IsString()
  description: string;
}

export class CreateResponseTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'At least one field is required' })
  @ValidateNested({ each: true })
  @Type(() => ResponseTemplateFieldDto)
  fields: ResponseTemplateFieldDto[];

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  createdBy?: string;
}

export class UpdateResponseTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResponseTemplateFieldDto)
  fields?: ResponseTemplateFieldDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  updatedBy?: string;
}

export class GetResponseTemplateByBrandDto {
  @IsString()
  brand: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
