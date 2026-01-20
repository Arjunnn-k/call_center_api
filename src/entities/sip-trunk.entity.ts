import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type SipTrunkDocument = SipTrunk & Document;

@Schema({ timestamps: true })
export class SipTrunk {
  @Prop({ required: true, unique: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, trim: true })
  trunkId: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  provider?: string;

  @Prop()
  region?: string;
}

export const SipTrunkSchema = SchemaFactory.createForClass(SipTrunk);

// Indexes
SipTrunkSchema.index({ name: 1 });
SipTrunkSchema.index({ trunkId: 1 });
SipTrunkSchema.index({ isActive: 1 });
