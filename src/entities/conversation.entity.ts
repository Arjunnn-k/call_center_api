import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ConversationDocument = Conversation & Document;

@Schema({ timestamps: true })
export class Conversation {
  @Prop({ type: Types.ObjectId, ref: 'Call', required: true })
  call: Types.ObjectId;

  @Prop([
    {
      id: { type: String, required: true },
      from: { type: String, enum: ['user', 'agent', 'system'], required: true },
      text: { type: String, required: true },
      timestamp: { type: Date, required: true },
      metadata: {
        sentiment: { type: String, enum: ['positive', 'negative', 'neutral'] },
        intent: { type: String },
        confidence: { type: Number, min: 0, max: 1 },
      },
    },
  ])
  messages: Array<{
    id: string;
    from: 'user' | 'agent' | 'system';
    text: string;
    timestamp: Date;
    metadata?: {
      sentiment?: 'positive' | 'negative' | 'neutral';
      intent?: string;
      confidence?: number;
    };
  }>;

  @Prop({ trim: true })
  summary?: string;

  @Prop([{ type: String, trim: true }])
  keyPoints?: string[];

  @Prop({ enum: ['positive', 'negative', 'neutral'] })
  sentiment?: string;

  @Prop({ required: true })
  duration: number;
}

export const ConversationSchema = SchemaFactory.createForClass(Conversation);

// Indexes
ConversationSchema.index({ call: 1 });
ConversationSchema.index({ 'messages.timestamp': 1 });
