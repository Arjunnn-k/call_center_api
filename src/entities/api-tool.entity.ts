import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ApiToolDocument = ApiTool & Document;

@Schema({ timestamps: true })
export class ApiTool {
  @Prop({ required: true })
  name: string;

  @Prop()
  description?: string;

  @Prop({ required: true, enum: ['call.start', 'call.end'], default: 'call.end' })
  trigger: 'call.start' | 'call.end';

  @Prop({
    required: true,
    type: {
      method: { type: String, enum: ['GET', 'POST', 'PUT', 'DELETE'], required: true },
      urlTemplate: { type: String, required: true },
      headers: { type: Map, of: String, default: {} },
    },
  })
  request: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    urlTemplate: string;
    headers: Record<string, string>;
  };

  @Prop({ type: Object, default: {} })
  responseMapping: Record<string, string>; // { "variableName": "description of what to extract" }

  @Prop({ default: false })
  includeCallUrl: boolean; // Include S3 URL of call recording in request

  @Prop({ default: false })
  includeTranscript: boolean; // Include full transcript in request

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: 30000 })
  timeout: number; // milliseconds

  @Prop({ type: Types.ObjectId, ref: 'Brand' })
  brand?: Types.ObjectId;

  @Prop({ type: Date })
  createdAt?: Date;

  @Prop({ type: Date })
  updatedAt?: Date;
}

export const ApiToolSchema = SchemaFactory.createForClass(ApiTool);
