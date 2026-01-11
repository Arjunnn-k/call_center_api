import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ConversationTemplateDocument = ConversationTemplate & Document;

@Schema({ timestamps: true })
export class AgentScript {
  @Prop({ required: true })
  'hi-en': string;

  @Prop({ required: true })
  'en-US': string;
}

@Schema({ _id: false })
export class ScriptStep {
  @Prop({ required: true, enum: ['agent', 'customer'] })
  speaker: string;

  @Prop()
  agent_script_id?: string;

  @Prop()
  intent?: string;

  @Prop()
  customer_utterance?: string;

  @Prop()
  function_call?: string;
}

@Schema({ _id: false })
export class ConversationScenario {
  @Prop({ required: true })
  scenario_id: string;

  @Prop({ required: true })
  scenario_description: string;

  @Prop({ type: [ScriptStep], required: true })
  conversation_flow: ScriptStep[];
}

@Schema({ timestamps: true })
export class ConversationTemplate {
  @Prop({ required: true, unique: true })
  name: string;

  @Prop({ required: true })
  brand: string;

  @Prop({ required: true })
  description: string;

  @Prop({ type: Object, required: true })
  agent_response_scripts: Record<string, AgentScript>;

  @Prop({ type: [ConversationScenario], required: true })
  conversation_scenarios: ConversationScenario[];

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  version: string;

  @Prop()
  createdBy: string;

  @Prop()
  updatedBy: string;
}

export const ConversationTemplateSchema =
  SchemaFactory.createForClass(ConversationTemplate);

// Create indexes for better query performance
ConversationTemplateSchema.index({ brand: 1, isActive: 1 });
ConversationTemplateSchema.index({ name: 1 });
ConversationTemplateSchema.index({ createdAt: -1 });
