import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ContactDocument = Contact & Document;

@Schema({ timestamps: true })
export class Contact {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  phone: string;

  @Prop({ lowercase: true, trim: true })
  email?: string;

  @Prop({
    type: {
      name: { type: String, trim: true },
      price: { type: Number },
      year: { type: Number },
      variant: { type: String, trim: true },
    },
  })
  vehicle?: {
    name: string;
    price?: number;
    year?: number;
    variant?: string;
  };

  @Prop({ enum: ['male', 'female', 'other'] })
  gender?: string;

  @Prop({
    type: {
      street: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      pincode: { type: String, trim: true },
    },
  })
  address?: {
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };

  @Prop({ trim: true })
  notes?: string;

  @Prop([{ type: String, trim: true }])
  tags?: string[];

  @Prop({ trim: true })
  source?: string;

  @Prop({ type: Types.ObjectId, ref: 'Brand', required: true })
  brand: Types.ObjectId;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  lastContacted?: Date;
}

export const ContactSchema = SchemaFactory.createForClass(Contact);

// Indexes
ContactSchema.index({ phone: 1 });
ContactSchema.index({ brand: 1 });
ContactSchema.index({ name: 1 });
ContactSchema.index({ tags: 1 });
