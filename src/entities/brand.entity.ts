import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type BrandDocument = Brand & Document;

@Schema({ timestamps: true })
export class Brand {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop()
  logo?: string;

  @Prop({
    type: {
      timezone: { type: String, default: 'Asia/Kolkata' },
      businessHours: {
        start: { type: String, default: '09:00' },
        end: { type: String, default: '18:00' },
      },
      callSettings: {
        maxCallDuration: { type: Number, default: 30 },
        retryAttempts: { type: Number, default: 3 },
        callInterval: { type: Number, default: 5 },
      },
    },
    default: {
      timezone: 'Asia/Kolkata',
      businessHours: { start: '09:00', end: '18:00' },
      callSettings: { maxCallDuration: 30, retryAttempts: 3, callInterval: 5 },
    },
  })
  settings: {
    timezone: string;
    businessHours: {
      start: string;
      end: string;
    };
    callSettings: {
      maxCallDuration: number;
      retryAttempts: number;
      callInterval: number;
    };
  };
}

export const BrandSchema = SchemaFactory.createForClass(Brand);
