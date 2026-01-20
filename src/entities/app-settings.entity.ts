import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AppSettingsDocument = AppSettings & Document;

@Schema({ timestamps: true })
export class AppSettings {
  @Prop({ required: true, unique: true, default: 'global' })
  key: string;

  @Prop({ type: Types.ObjectId, ref: 'SipTrunk', required: false })
  defaultSipTrunk?: Types.ObjectId;

  @Prop()
  updatedBy?: string;
}

export const AppSettingsSchema = SchemaFactory.createForClass(AppSettings);

// Indexes
AppSettingsSchema.index({ key: 1 });
