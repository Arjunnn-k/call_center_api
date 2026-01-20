import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type ConversationFlowDocument = ConversationFlow & Document;

@Schema({ timestamps: true })
export class ConversationFlow {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  flowData: any; // Contains: intent_responses, task_and_goals, conversation_flow_guidance

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const ConversationFlowSchema =
  SchemaFactory.createForClass(ConversationFlow);

// Indexes
ConversationFlowSchema.index({ brand: 1 });
ConversationFlowSchema.index({ conversationId: 1 });
ConversationFlowSchema.index({ isActive: 1 });
ConversationFlowSchema.index({ isDefault: 1 });

