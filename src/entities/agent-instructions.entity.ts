import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type AgentInstructionsDocument = AgentInstructions & Document;

@Schema({ timestamps: true })
export class AgentInstructions {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  instructions: any; // Contains: instructions, identity, style, response_guidelines, contextual_awareness

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const AgentInstructionsSchema =
  SchemaFactory.createForClass(AgentInstructions);

// Indexes
AgentInstructionsSchema.index({ brand: 1 });
AgentInstructionsSchema.index({ conversationId: 1 });
AgentInstructionsSchema.index({ isActive: 1 });
AgentInstructionsSchema.index({ isDefault: 1 });

