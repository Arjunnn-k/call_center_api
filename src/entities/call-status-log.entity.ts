import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CallStatusLogDocument = CallStatusLog & Document;

@Schema({ timestamps: true })
export class CallStatusLog {
  @Prop({ type: Types.ObjectId, ref: 'Call', required: true })
  call: Types.ObjectId;

  @Prop({ required: true })
  status: string;

  @Prop({ required: true })
  timestamp: Date;

  @Prop()
  roomName?: string;

  @Prop()
  phoneNumber?: string;

  @Prop()
  participantId?: string;

  @Prop()
  duration?: number;

  @Prop()
  errorMessage?: string;

  @Prop({ type: Object })
  metadata?: any;

  @Prop()
  source: string; // 'agent', 'system', 'manual'
}

export const CallStatusLogSchema = SchemaFactory.createForClass(CallStatusLog);

// Indexes for efficient querying
CallStatusLogSchema.index({ call: 1, timestamp: -1 });
CallStatusLogSchema.index({ status: 1 });
CallStatusLogSchema.index({ roomName: 1 });
CallStatusLogSchema.index({ phoneNumber: 1 });
CallStatusLogSchema.index({ timestamp: -1 });
