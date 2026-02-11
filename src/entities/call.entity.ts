import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types, Schema as MongooseSchema } from "mongoose";

export type CallDocument = Call & Document;

@Schema({ timestamps: true })
export class Call {
  @Prop({ type: Types.ObjectId, ref: "Contact", required: true })
  contact: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "User", required: false })
  agent?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "Brand", required: true })
  brand: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: "SipTrunk", required: true })
  sipTrunk: Types.ObjectId;

  @Prop({
    enum: [
      "scheduled",
      "in_progress",
      "completed",
      "failed",
      "cancelled",
      "participant_joined",
      "audio_connected",
      "participant_disconnected",
    ],
    default: "scheduled",
  })
  status: string;

  @Prop({ enum: ["single", "bulk"], required: true })
  type: string;

  @Prop({ type: Number, default: 0 })
  conversationId: number;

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

  @Prop()
  templateId?: string; // Response template ID selected when creating the call

  @Prop({ type: [{ type: Types.ObjectId, ref: 'ApiTool' }], default: [] })
  apiTools?: Types.ObjectId[]; // Selected API tools to execute for this call

  @Prop({
    type: [
      {
        timestamp: { type: Date, required: true },
        speaker: { type: String, enum: ["agent", "customer"], required: true },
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
    speaker: "agent" | "customer";
    message: string;
    intent?: string;
    confidence?: number;
    metadata?: any;
  }>;

  @Prop({ type: [String], default: [] })
  transcript?: string[];

  @Prop({
    type: {
      status: {
        type: String,
        enum: ["pending", "processing", "completed", "failed"],
        default: "pending",
      },
      fullText: { type: String },
      segments: {
        type: [
          {
            speaker: { type: String },
            text: { type: String },
            start: { type: Number },
            end: { type: Number },
            words: {
              type: [
                {
                  word: { type: String },
                  start: { type: Number },
                  end: { type: Number },
                },
              ],
            },
          },
        ],
        default: [],
      },
      processedAt: { type: Date },
      error: { type: String },
      elevenlabsResponse: { type: Object },
    },
  })
  detailedTranscription?: {
    status?: "pending" | "processing" | "completed" | "failed";
    fullText?: string;
    segments?: Array<{
      speaker: string;
      text: string;
      start: number;
      end: number;
      words?: Array<{
        word: string;
        start: number;
        end: number;
      }>;
    }>;
    processedAt?: Date;
    error?: string;
    elevenlabsResponse?: any;
  };

  @Prop({
    type: {
      result: {
        type: String,
        enum: [
          "interested",
          "not_interested",
          "callback_requested",
          "no_answer",
          "busy",
          "invalid_number",
        ],
      },
      followUpDate: { type: Date },
      priority: { type: String, enum: ["low", "medium", "high"] },
    },
  })
  outcome?: {
    result?: string;
    followUpDate?: Date;
    priority?: string;
  };

  @Prop({
    type: Object,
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
    apiTools?: Array<{
      toolName: string;
      toolId: string;
      trigger: string;
      executedAt: Date;
      executionTimeMs: number;
      llmExtractedFields?: any;
      apiResponseVariables?: any;
      apiResponse?: any;
      error?: string;
      errorStack?: string;
    }>;
    [key: string]: any; // Allow additional custom fields
  };

  @Prop({
    type: [
      {
        receivedAt: { type: Date, default: Date.now },
        data: { type: Object, required: false, default: {} },
        source: { type: String }, // Optional: identify which API tool sent this
      },
    ],
    default: [],
  })
  responseApiTools?: Array<{
    receivedAt: Date;
    data?: Record<string, any>;
    source?: string;
  }>;

  @Prop({
    type: {
      status: {
        type: String,
        enum: ["pending", "processing", "completed", "failed"],
        default: "pending",
      },
      satisfactionScore: { type: Number, min: 0, max: 100 },
      sentiment: { type: String, enum: ["positive", "neutral", "negative"] },
      summary: { type: String },
      keyPoints: { type: [String], default: [] },
      issues: { type: [String], default: [] },
      recommendations: { type: [String], default: [] },
      queuedAt: { type: Date },
      analyzedAt: { type: Date },
      error: { type: String },
      aiResponse: { type: Object },
      geminiResponse: { type: Object }, // Deprecated: kept for backward compatibility
      fields: {
        type: [
          {
            name: String,
            details: String,
            response: { type: MongooseSchema.Types.Mixed },
          },
        ],
        default: [],
      },
    },
  })
  analytics?: {
    status?: "pending" | "processing" | "completed" | "failed";
    satisfactionScore?: number;
    sentiment?: "positive" | "neutral" | "negative";
    summary?: string;
    keyPoints?: string[];
    issues?: string[];
    recommendations?: string[];
    queuedAt?: Date;
    analyzedAt?: Date;
    fields?: Array<{
      name: string;
      details: string;
      response: any;
    }>;
    error?: string;
    aiResponse?: any; // ChatGPT or AI response
    geminiResponse?: any; // Deprecated: kept for backward compatibility
  };

  @Prop({
    type: {
      templateId: { type: String }, // Template ID from callinsights
      templateName: { type: String },
      callinsightsCallId: { type: String }, // Call details ID from callinsights
      processingStatus: {
        type: String,
        enum: ["pending", "processing", "completed", "failed"],
        default: "pending",
      },
      extractedData: { type: Object }, // Structured data extracted from template
      transcription: { type: Object }, // Transcription from callinsights
      analytics: { type: Object }, // Analytics from callinsights
      processedAt: { type: Date },
      error: { type: String },
    },
  })
  templateProcessing?: {
    templateId?: string;
    templateName?: string;
    callinsightsCallId?: string;
    processingStatus?: "pending" | "processing" | "completed" | "failed";
    extractedData?: Record<string, any>;
    transcription?: any;
    analytics?: any;
    processedAt?: Date;
    error?: string;
  };

  @Prop({
    type: {
      metadata: {
        type: {
          callId: { type: String },
          roomName: { type: String },
          phoneNumber: { type: String },
          tag: { type: String },
          storedAt: { type: Date },
          totalEntries: { type: Number },
        },
      },
      entries: {
        type: [
          {
            type: { type: String },  // "CALL" or "CHUNK"
            rid: { type: String },   // request_id (shortened)
            ts: { type: Number },    // timestamp
            payload: { type: Object },  // For CALL type: contains the LLM request
            chunk: { type: Object },    // For CHUNK type: contains the LLM response
          },
        ],
      },
    },
    default: { metadata: {}, entries: [] },
  })
  llmLogs?: {
    metadata?: {
      callId?: string;
      roomName?: string;
      phoneNumber?: string;
      tag?: string;
      storedAt?: Date;
      totalEntries?: number;
    };
    entries?: Array<{
      type?: string;  // "CALL" or "CHUNK"
      rid?: string;   // request_id
      ts?: number;    // timestamp
      payload?: any;  // For CALL type
      chunk?: any;    // For CHUNK type
    }>;
  };
}

export const CallSchema = SchemaFactory.createForClass(Call);

// Indexes
CallSchema.index({ contact: 1 });
CallSchema.index({ agent: 1 });
CallSchema.index({ brand: 1 });
CallSchema.index({ sipTrunk: 1 });
CallSchema.index({ status: 1 });
CallSchema.index({ scheduledAt: 1 });
CallSchema.index({ createdAt: -1 });
CallSchema.index({ room: 1 }); // Index for room name lookups
CallSchema.index({ conversationId: 1 }); // Index for conversation type filtering
