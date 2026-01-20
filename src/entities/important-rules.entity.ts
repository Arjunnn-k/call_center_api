import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type ImportantRulesDocument = ImportantRules & Document;

@Schema({ timestamps: true })
export class ImportantRules {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  rules: any; // Contains: number_pronunciation_rules, timeout_handling, error_handling, interruption_handlers

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const ImportantRulesSchema =
  SchemaFactory.createForClass(ImportantRules);

// Indexes
ImportantRulesSchema.index({ brand: 1 });
ImportantRulesSchema.index({ conversationId: 1 });
ImportantRulesSchema.index({ isActive: 1 });
ImportantRulesSchema.index({ isDefault: 1 });

