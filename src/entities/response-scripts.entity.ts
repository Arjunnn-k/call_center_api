import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type ResponseScriptsDocument = ResponseScripts & Document;

@Schema({ timestamps: true })
export class ResponseScripts {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number; // Maps to conversation_0.json, conversation_1.json, etc.

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Object, required: true })
  scripts: any; // Contains: response_guidance, agent_response_scripts

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const ResponseScriptsSchema =
  SchemaFactory.createForClass(ResponseScripts);

// Indexes
ResponseScriptsSchema.index({ brand: 1 });
ResponseScriptsSchema.index({ conversationId: 1 });
ResponseScriptsSchema.index({ isActive: 1 });
ResponseScriptsSchema.index({ isDefault: 1 });

