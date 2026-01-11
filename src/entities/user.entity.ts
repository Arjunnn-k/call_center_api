import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type UserDocument = User & Document;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, minlength: 6 })
  password: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ enum: ['admin', 'agent', 'manager'], default: 'agent' })
  role: string;

  @Prop({ type: Types.ObjectId, ref: 'Brand', required: true })
  brand: Types.ObjectId;

  @Prop({
    type: {
      phone: { type: String, trim: true },
      avatar: { type: String },
      department: { type: String, trim: true },
    },
    default: {},
  })
  profile: {
    phone?: string;
    avatar?: string;
    department?: string;
  };

  @Prop({
    type: {
      notifications: { type: Boolean, default: true },
      theme: {
        type: String,
        enum: ['light', 'dark', 'system'],
        default: 'system',
      },
      language: { type: String, default: 'en' },
    },
    default: {
      notifications: true,
      theme: 'system',
      language: 'en',
    },
  })
  preferences: {
    notifications: boolean;
    theme: string;
    language: string;
  };

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  lastLogin?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

// Indexes
UserSchema.index({ brand: 1 });
UserSchema.index({ role: 1 });
