import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CallDocument = Call & Document;

@Schema({ timestamps: true })
export class Call {
  @Prop({ type: Types.ObjectId, ref: 'Contact', required: true })
  contact: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  agent?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Brand', required: true })
  brand: Types.ObjectId;

  @Prop({
    enum: ['scheduled', 'in_progress', 'completed', 'failed', 'cancelled', 'participant_joined', 'audio_connected', 'participant_disconnected'],
    default: 'scheduled',
  })
  status: string;

  @Prop({ enum: ['single', 'bulk'], required: true })
  type: string;

  @Prop()
  scheduledAt?: Date;

  @Prop()
  startedAt?: Date;

  @Prop()
  completedAt?: Date;

  @Prop()
  duration?: number;

  @Prop()
  recordingUrl?: string;

  @Prop()
  s3Url?: string;

  @Prop()
  callId?: string;

  @Prop()
  room?: string;

  @Prop({ trim: true })
  notes?: string;

  @Prop({
    type: [
      {
        timestamp: { type: Date, required: true },
        speaker: { type: String, enum: ['agent', 'customer'], required: true },
        message: { type: String, required: true },
        intent: { type: String },
        confidence: { type: Number },
        metadata: { type: Object },
      },
    ],
    default: [],
  })
  conversation?: Array<{
    timestamp: Date;
    speaker: 'agent' | 'customer';
    message: string;
    intent?: string;
    confidence?: number;
    metadata?: any;
  }>;

  @Prop({ type: [String], default: [] })
  transcript?: string[];

  @Prop({
    type: {
      result: {
        type: String,
        enum: [
          'interested',
          'not_interested',
          'callback_requested',
          'no_answer',
          'busy',
          'invalid_number',
        ],
      },
      followUpDate: { type: Date },
      priority: { type: String, enum: ['low', 'medium', 'high'] },
    },
  })
  outcome?: {
    result?: string;
    followUpDate?: Date;
    priority?: string;
  };

  @Prop({
    type: {
      retryCount: { type: Number, default: 0 },
      maxRetries: { type: Number, default: 3 },
      callQueueId: { type: String },
      bulkCallId: { type: String },
    },
    default: {
      retryCount: 0,
      maxRetries: 3,
    },
  })
  metadata?: {
    retryCount: number;
    maxRetries: number;
    callQueueId?: string;
    bulkCallId?: string;
  };
}

export const CallSchema = SchemaFactory.createForClass(Call);

// Indexes
CallSchema.index({ contact: 1 });
CallSchema.index({ agent: 1 });
CallSchema.index({ brand: 1 });
CallSchema.index({ status: 1 });
CallSchema.index({ scheduledAt: 1 });
CallSchema.index({ createdAt: -1 });
CallSchema.index({ room: 1 }); // Index for room name lookups
