import { IsNotEmpty, IsNumber, IsString, IsOptional, IsObject } from 'class-validator';

export class UploadConversationDto {
  @IsNumber()
  @IsNotEmpty()
  conversationId: number;

  @IsString()
  @IsOptional()
  brandId?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsNotEmpty()
  data: {
    identity?: string;
    style?: any;
    response_guidelines?: string[];
    contextual_awareness?: any;
    task_and_goals?: any;
    error_handling?: any;
    timeout_handling?: any;
    interruption_handlers?: any;
    agent_info?: any;
    dial_info?: any;
    vehicle_info?: any;
    critical_rules?: string;
    conversation_flow_guidance?: any;
  };
}
