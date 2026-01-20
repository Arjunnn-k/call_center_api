import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ResponseTemplateDocument = ResponseTemplate & Document;

@Schema({ _id: false })
export class ResponseTemplateField {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  description: string;
}

export const ResponseTemplateFieldSchema =
  SchemaFactory.createForClass(ResponseTemplateField);

@Schema({ timestamps: true })
export class ResponseTemplate {
  @Prop({ required: true, unique: true })
  name: string;

  @Prop()
  brand?: string;

  @Prop()
  description?: string;

  @Prop({ type: [ResponseTemplateFieldSchema], required: true, default: [] })
  fields: ResponseTemplateField[];

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  version?: string;

  @Prop()
  createdBy?: string;

  @Prop()
  updatedBy?: string;
}

export const ResponseTemplateSchema =
  SchemaFactory.createForClass(ResponseTemplate);

// Create indexes for better query performance
ResponseTemplateSchema.index({ brand: 1, isActive: 1 });
ResponseTemplateSchema.index({ name: 1 });
ResponseTemplateSchema.index({ createdAt: -1 });
