import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type ConversationScenariosDocument = ConversationScenarios & Document;

@Schema({ timestamps: true })
export class ConversationScenarios {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  scenarios: any; // Contains: conversation_scenarios array (legacy, may be merged into flow)

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const ConversationScenariosSchema =
  SchemaFactory.createForClass(ConversationScenarios);

// Indexes
ConversationScenariosSchema.index({ brand: 1 });
ConversationScenariosSchema.index({ conversationId: 1 });
ConversationScenariosSchema.index({ isActive: 1 });
ConversationScenariosSchema.index({ isDefault: 1 });

