import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AgentScriptDto {
  @IsString()
  'hi-en': string;

  @IsString()
  'en-US': string;
}

export class ScriptStepDto {
  @IsEnum(['agent', 'customer'])
  speaker: string;

  @IsOptional()
  @IsString()
  agent_script_id?: string;

  @IsOptional()
  @IsString()
  intent?: string;

  @IsOptional()
  @IsString()
  customer_utterance?: string;

  @IsOptional()
  @IsString()
  function_call?: string;
}

export class ConversationScenarioDto {
  @IsString()
  scenario_id: string;

  @IsString()
  scenario_description: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScriptStepDto)
  conversation_flow: ScriptStepDto[];
}

export class CreateConversationDto {
  @IsString()
  name: string;

  @IsString()
  brand: string;

  @IsString()
  description: string;

  @IsOptional()
  agent_response_scripts: Record<string, AgentScriptDto>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConversationScenarioDto)
  conversation_scenarios: ConversationScenarioDto[];

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  createdBy?: string;
}

export class UpdateConversationDto {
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
  agent_response_scripts?: Record<string, AgentScriptDto>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConversationScenarioDto)
  conversation_scenarios?: ConversationScenarioDto[];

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

export class GetConversationByBrandDto {
  @IsString()
  brand: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
