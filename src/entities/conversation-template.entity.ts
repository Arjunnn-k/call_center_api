import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type ConversationTemplateDocument = ConversationTemplate & Document;

@Schema({ timestamps: true })
export class ConversationTemplate {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  data: any; // Full conversation JSON structure

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const ConversationTemplateSchema =
  SchemaFactory.createForClass(ConversationTemplate);

// Indexes
ConversationTemplateSchema.index({ brand: 1 });
ConversationTemplateSchema.index({ conversationId: 1 });
ConversationTemplateSchema.index({ isActive: 1 });
ConversationTemplateSchema.index({ isDefault: 1 });

