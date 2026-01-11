import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CallQueueDocument = CallQueue & Document;

@Schema({ timestamps: true })
export class CallQueue {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ type: Types.ObjectId, ref: 'Brand', required: true })
  brand: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  agent: Types.ObjectId;

  @Prop([{ type: Types.ObjectId, ref: 'Contact' }])
  contacts: Types.ObjectId[];

  @Prop({
    enum: ['pending', 'in_progress', 'completed', 'paused', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Prop({
    type: {
      startTime: { type: Date, required: true },
      endTime: { type: Date, required: true },
      callInterval: { type: Number, default: 5 },
      maxRetries: { type: Number, default: 3 },
    },
  })
  settings: {
    startTime: Date;
    endTime: Date;
    callInterval: number;
    maxRetries: number;
  };

  @Prop({
    type: {
      total: { type: Number, default: 0 },
      completed: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      currentIndex: { type: Number, default: 0 },
    },
    default: {
      total: 0,
      completed: 0,
      failed: 0,
      currentIndex: 0,
    },
  })
  progress: {
    total: number;
    completed: number;
    failed: number;
    currentIndex: number;
  };

  @Prop([
    {
      contact: { type: Types.ObjectId, ref: 'Contact' },
      call: { type: Types.ObjectId, ref: 'Call' },
      status: { type: String, enum: ['completed', 'failed', 'skipped'] },
      error: { type: String },
    },
  ])
  results: Array<{
    contact?: Types.ObjectId;
    call?: Types.ObjectId;
    status?: string;
    error?: string;
  }>;
}

export const CallQueueSchema = SchemaFactory.createForClass(CallQueue);

// Indexes
CallQueueSchema.index({ brand: 1 });
CallQueueSchema.index({ agent: 1 });
CallQueueSchema.index({ status: 1 });
CallQueueSchema.index({ createdAt: -1 });
