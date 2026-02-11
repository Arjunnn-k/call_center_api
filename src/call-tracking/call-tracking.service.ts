import { Injectable, Logger, Inject, forwardRef } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Call, CallDocument } from "../entities/call.entity";
import {
  CallStatusLog,
  CallStatusLogDocument,
} from "../entities/call-status-log.entity";
import {
  CallStatusUpdateDto,
  LiveCallData,
  ConversationEntry,
} from "./call-tracking.controller";
import { ResponseTemplatesService } from "../response-templates/response-templates.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { ApiToolsService } from "../api-tools/api-tools.service";

@Injectable()
export class CallTrackingService {
  private readonly logger = new Logger(CallTrackingService.name);

  // In-memory storage for live call data
  private liveCallsMap: Map<string, LiveCallData> = new Map(); // roomName -> LiveCallData
  private callIdToRoomMap: Map<string, string> = new Map(); // callId -> roomName
  private phoneToRoomMap: Map<string, string> = new Map(); // phoneNumber -> roomName

  constructor(
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    @InjectModel(CallStatusLog.name)
    private callStatusLogModel: Model<CallStatusLogDocument>,
    @Inject(forwardRef(() => ResponseTemplatesService))
    private responseTemplatesService: ResponseTemplatesService,
    @Inject(forwardRef(() => AnalyticsService))
    private analyticsService: AnalyticsService,
    @Inject(forwardRef(() => ApiToolsService))
    private apiToolsService: ApiToolsService
  ) {}

  /**
   * Helper function to clean room name by removing extra quotes and escapes
   */
  private cleanRoomName(roomName: string): string {
    if (!roomName) return roomName;

    let cleaned = roomName.trim();

    // Remove escaped quotes (e.g., \"room-123\" -> room-123)
    cleaned = cleaned.replace(/\\"/g, "");
    cleaned = cleaned.replace(/\\'/g, "");

    // Remove surrounding quotes if they exist
    while (
      (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'"))
    ) {
      cleaned = cleaned.slice(1, -1);
    }

    this.logger.log(`🧹 Cleaned room name: "${roomName}" -> "${cleaned}"`);
    return cleaned;
  }

  /**
   * Helper function to normalize phone numbers for comparison
   * Strips all non-digit characters and compares only the numeric part
   */
  private normalizePhoneNumber(phone: string): string {
    if (!phone) return "";
    // Remove all non-digit characters (spaces, dashes, parentheses, plus signs, etc.)
    return phone.replace(/\D/g, "");
  }

  /**
   * Helper function to compare phone numbers by normalizing them first
   */
  private phoneNumbersMatch(phone1: string, phone2: string): boolean {
    const normalized1 = this.normalizePhoneNumber(phone1);
    const normalized2 = this.normalizePhoneNumber(phone2);

    // Check if one is a substring of the other (for cases like "+91 12345" vs "12345")
    // Or if they're exactly equal
    return (
      normalized1 === normalized2 ||
      normalized1.endsWith(normalized2) ||
      normalized2.endsWith(normalized1)
    );
  }

  /**
   * Update call status from LiveKit agent
   */
  async updateCallStatus(statusData: CallStatusUpdateDto): Promise<any> {
    const {
      roomName,
      phoneNumber,
      status,
      timestamp,
      participantId,
      duration,
      errorMessage,
      metadata,
      s3Url,
    } = statusData;

    this.logger.log(
      `📞 Status Update: ${roomName} - ${status} for ${phoneNumber}`
    );
    this.logger.log(`📞 Full status data: ${JSON.stringify(statusData)}`);

    // Debug S3 URL specifically
    if (s3Url) {
      this.logger.log(`🎵 S3 URL received: ${s3Url}`);
    } else {
      this.logger.log(`⚠️ No S3 URL provided in status update`);
    }

    try {
      // Find or create live call data
      let liveCall = this.liveCallsMap.get(roomName);

      // Helper to parse timestamp (handles both ISO and millisecond strings)
      const parseTimestamp = (ts: string): Date => {
        if (/^\d+$/.test(ts)) {
          return new Date(parseInt(ts, 10));
        }
        return new Date(ts);
      };

      if (!liveCall) {
        // Try to find the call in database by room name first, then by phone number
        const dbCall = await this.findCallByRoomOrPhone(roomName, phoneNumber);

        liveCall = {
          callId: dbCall
            ? (dbCall._id as any).toString()
            : this.generateTempId(),
          roomName,
          phoneNumber,
          status,
          lastUpdate: parseTimestamp(timestamp),
          conversationCount: 0,
        };

        // Debug the callId being used
        this.logger.log(
          `🔍 Live call created with callId: ${liveCall.callId} (from DB: ${!!dbCall})`
        );

        this.liveCallsMap.set(roomName, liveCall);
        this.phoneToRoomMap.set(phoneNumber, roomName);

        if (dbCall) {
          this.callIdToRoomMap.set(liveCall.callId, roomName);

          // IMPORTANT: Update the call record with the room name if it doesn't have one
          if (!dbCall.room) {
            const cleanedRoomName = this.cleanRoomName(roomName);
            this.logger.log(
              `📝 Updating call ${liveCall.callId} with room name: ${cleanedRoomName}`
            );
            await this.callModel.findByIdAndUpdate(liveCall.callId, {
              room: cleanedRoomName,
            });
          }
        }
      }

      // Store the exact status log with timestamp
      await this.storeStatusLog(liveCall.callId, status, timestamp, {
        roomName,
        phoneNumber,
        participantId,
        duration,
        errorMessage,
        metadata,
        source: "agent",
      });

      // Update live call data with exact status
      liveCall.status = status;
      liveCall.lastUpdate = parseTimestamp(timestamp);

      if (participantId) {
        liveCall.participantId = participantId;
      }

      if (status === "in_progress" && !liveCall.startTime) {
        liveCall.startTime = parseTimestamp(timestamp);
      }

      if (
        (status === "completed" || status === "failed") &&
        !liveCall.endTime
      ) {
        liveCall.endTime = parseTimestamp(timestamp);
        if (duration) {
          liveCall.duration = duration;
        } else if (liveCall.startTime) {
          liveCall.duration = Math.round(
            (liveCall.endTime.getTime() - liveCall.startTime.getTime()) / 1000
          );
        }
      }

      // Update database if we have a valid call ID
      if (liveCall.callId && !liveCall.callId.startsWith("temp_")) {
        this.logger.log(
          `🔄 Updating database call ${liveCall.callId} with status: ${status}`
        );
        await this.updateDatabaseCall(liveCall, status, errorMessage, s3Url);
      } else {
        this.logger.warn(
          `⚠️ Skipping database update - callId: ${liveCall.callId} (temp or missing)`
        );
        this.logger.warn(
          `⚠️ This means the S3 URL will NOT be saved to the database!`
        );

        // CRITICAL: Try to find the real call and update it
        // This happens when the agent sends status before we've matched the call to the database
        this.logger.log(
          `🔄 Attempting to find and update call by phone: ${phoneNumber}`
        );
        const realCall = await this.findCallByRoomOrPhone(
          roomName,
          phoneNumber
        );

        if (realCall) {
          const realCallId = (realCall._id as any).toString();
          this.logger.log(
            `✅ Found real call: ${realCallId}, updating temp ID and saving to database`
          );

          // Update the liveCall with the real ID
          liveCall.callId = realCallId;
          this.callIdToRoomMap.set(realCallId, roomName);

          // Update the room name in database if needed
          if (!realCall.room) {
            const cleanedRoomName = this.cleanRoomName(roomName);
            await this.callModel.findByIdAndUpdate(realCallId, {
              room: cleanedRoomName,
            });
            this.logger.log(
              `📝 Updated call ${realCallId} with room name: ${cleanedRoomName}`
            );
          }

          // Now update with the status and s3Url
          await this.updateDatabaseCall(liveCall, status, errorMessage, s3Url);
        } else if (s3Url && status === "completed") {
          // Last resort fallback
          this.logger.log(
            `🔄 Last resort: Attempting fallback update for S3 URL: ${s3Url}`
          );
          await this.fallbackUpdateCallWithS3Url(phoneNumber, s3Url, roomName);
        }
      }

      // Clean up completed calls after some time
      if (status === "completed" || status === "failed") {
        setTimeout(() => {
          this.cleanupCall(roomName);
        }, 60000); // Clean up after 1 minute
      }

      return {
        callId: liveCall.callId,
        status: liveCall.status,
        roomName,
      };
    } catch (error) {
      this.logger.error(`Error updating call status: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get call status by call ID
   */
  async getCallStatus(callId: string): Promise<LiveCallData | null> {
    const roomName = this.callIdToRoomMap.get(callId);
    if (roomName) {
      return this.liveCallsMap.get(roomName) || null;
    }

    // Fallback: try to find by call ID in our live calls
    for (const liveCall of this.liveCallsMap.values()) {
      if (liveCall.callId === callId) {
        return liveCall;
      }
    }

    // If not in memory, check database for completed/historical call
    try {
      const dbCall = await this.callModel
        .findById(callId)
        .populate("contact", "phone name")
        .exec();
      if (dbCall) {
        // Get status history from logs
        const statusHistory = await this.getCallStatusHistory(callId);
        const latestStatus =
          statusHistory.length > 0 ? statusHistory[0].status : dbCall.status;

        // Extract phone number from populated contact
        const contact = dbCall.contact as any;
        const phoneNumber = contact?.phone || "";

        return {
          callId: callId,
          roomName:
            statusHistory.length > 0
              ? statusHistory[0].roomName || ""
              : dbCall.room || "",
          phoneNumber: phoneNumber,
          status: latestStatus,
          startTime: dbCall.startedAt,
          endTime: dbCall.completedAt,
          duration: dbCall.duration,
          lastUpdate:
            (dbCall as any).updatedAt || new Date((dbCall as any).createdAt),
          conversationCount: 0,
          // Include responseApiTools and analytics for dashboard display
          responseApiTools: dbCall.responseApiTools || [],
          analytics: dbCall.analytics || {},
          templateProcessing: (dbCall as any).templateProcessing || null,
        };
      }
    } catch (error) {
      this.logger.error(`Error fetching call from database: ${error.message}`);
    }

    return null;
  }

  /**
   * Get conversation history from call document
   * Checks both call.transcript and call.templateProcessing.transcription
   */
  async getCallConversationFromDB(callId: string): Promise<any[]> {
    try {
      const call = await this.callModel.findById(callId).lean();

      if (!call) {
        this.logger.warn(`⚠️ Call not found: ${callId}`);
        return [];
      }

      // First, try to get conversation from templateProcessing.transcription (callinsights)
      if (call.templateProcessing?.transcription) {
        const callinsightsTranscription = call.templateProcessing.transcription;
        const conversation =
          this.convertCallinsightsTranscriptionToConversation(
            callinsightsTranscription
          );

        if (conversation.length > 0) {
          this.logger.log(
            `✅ Found ${conversation.length} messages from callinsights transcription for call ${callId}`
          );
          return conversation;
        }
      }

      // Fallback to call.transcript if no callinsights transcription
      // Only return the first transcript entry if there are duplicates
      // The transcript array may contain duplicate entries; deduplicate by string value
      if (Array.isArray(call.transcript) && call.transcript.length > 1) {
        // Remove duplicates by string value, preserving order
        const uniqueTranscripts = Array.from(new Set(call.transcript));
        // Return only the first unique transcript entry, or an empty array if none
        return uniqueTranscripts.length > 0 ? [uniqueTranscripts[0]] : [];
      }
      return call.transcript?.slice(1) || [];
    } catch (error) {
      this.logger.error(`Error getting conversation from DB: ${error.message}`);
      return [];
    }
  }

  /**
   * Convert callinsights transcription format to conversation format
   * Callinsights transcription is an array of objects with model and transcript
   * We ONLY use "Merged Transcript" - ignore all other transcripts
   */
  private convertCallinsightsTranscriptionToConversation(
    transcription: any
  ): any[] {
    try {
      if (!transcription) {
        return [];
      }

      // If transcription is an array (multiple models)
      if (Array.isArray(transcription)) {
        // ONLY use "Merged Transcript" - ignore all others
        const mergedTranscript = transcription.find(
          (t: any) => t.model === "Merged Transcript"
        );

        if (!mergedTranscript) {
          this.logger.warn(
            `No "Merged Transcript" found in transcription array. Available models: ${transcription.map((t: any) => t.model).join(", ")}`
          );
          return [];
        }

        if (!mergedTranscript.transcript) {
          this.logger.warn(`Merged Transcript found but transcript is empty`);
          return [];
        }

        this.logger.log(
          `✅ Using Merged Transcript for conversation (${transcription.length} total transcripts available)`
        );

        return this.parseTranscriptToConversation(mergedTranscript.transcript);
      }

      // If transcription is a single object
      if (typeof transcription === "object" && transcription.transcript) {
        return this.parseTranscriptToConversation(transcription.transcript);
      }

      // If transcription is a string
      if (typeof transcription === "string") {
        return [
          {
            timestamp: new Date(),
            speaker: "agent",
            message: transcription,
          },
        ];
      }

      return [];
    } catch (error) {
      this.logger.error(
        `Error converting callinsights transcription: ${error.message}`
      );
      return [];
    }
  }

  /**
   * Parse transcript (JSON array or string) to conversation format
   * Returns array of objects with: {id, timestamp, speaker, message, intent?, confidence?, metadata?}
   */
  private parseTranscriptToConversation(transcript: any): any[] {
    try {
      // If transcript is an array of objects with speaker and text
      if (Array.isArray(transcript)) {
        return transcript
          .filter((item: any) => item && (item.text || item.message)) // Filter out empty items
          .map((item: any, index: number) => {
            // Determine speaker
            const speakerRaw = item.speaker?.toLowerCase() || "";
            const speaker =
              speakerRaw === "agent" ||
              speakerRaw === "assistant" ||
              speakerRaw === "ai"
                ? "agent"
                : "customer";

            // Get message text
            const message = item.text || item.message || String(item);

            // Get timestamp
            let timestamp: Date;
            if (item.timestamp) {
              timestamp = new Date(item.timestamp);
            } else if (item.start_time || item.startTime) {
              timestamp = new Date(item.start_time || item.startTime);
            } else {
              // Estimate timestamp based on position
              timestamp = new Date(
                Date.now() - (transcript.length - index) * 1000
              );
            }

            return {
              id: item.id || `msg-${index}-${Date.now()}`,
              timestamp: timestamp.toISOString(),
              speaker: speaker,
              message: message,
              intent: item.intent,
              confidence: item.confidence,
              metadata: item.metadata,
            };
          });
      }

      // If transcript is a string, try to parse it as JSON first
      if (typeof transcript === "string") {
        try {
          const parsed = JSON.parse(transcript);
          if (Array.isArray(parsed)) {
            return this.parseTranscriptToConversation(parsed);
          }
        } catch {
          // Not JSON, treat as plain text
        }

        // Split by lines and try to identify speaker
        const lines = transcript.split("\n").filter((line) => line.trim());
        if (lines.length > 1) {
          return lines.map((line, index) => {
            const lineLower = line.toLowerCase();
            const speaker =
              lineLower.includes("agent") ||
              lineLower.includes("assistant") ||
              lineLower.includes("ai:")
                ? "agent"
                : "customer";

            // Remove speaker prefix if present
            const message = line
              .replace(/^(agent|assistant|ai|customer|user):\s*/i, "")
              .trim();

            return {
              id: `msg-${index}-${Date.now()}`,
              timestamp: new Date(
                Date.now() - (lines.length - index) * 1000
              ).toISOString(),
              speaker: speaker,
              message: message || line,
            };
          });
        }

        // Single string message
        return [
          {
            id: `msg-0-${Date.now()}`,
            timestamp: new Date().toISOString(),
            speaker: "agent",
            message: transcript,
          },
        ];
      }

      return [];
    } catch (error) {
      this.logger.error(`Error parsing transcript: ${error.message}`);
      return [];
    }
  }

  /**
   * Get live call data by room name
   */
  async getLiveCallDataByRoom(roomName: string): Promise<LiveCallData | null> {
    const liveCall = this.liveCallsMap.get(roomName);
    if (!liveCall) return null;

    // Get conversation count from database
    let conversationCount = 0;
    try {
      const call = await this.callModel
        .findById(liveCall.callId)
        .select("conversation")
        .lean();
      conversationCount = call?.conversation?.length || 0;
    } catch (error) {
      this.logger.error(`Error fetching conversation count: ${error.message}`);
    }

    return {
      ...liveCall,
      conversationCount,
    };
  }

  /**
   * Get all active calls
   */
  async getAllActiveCalls(): Promise<LiveCallData[]> {
    const activeCalls: LiveCallData[] = [];

    for (const [roomName, liveCall] of this.liveCallsMap.entries()) {
      // Get conversation count from database
      let conversationCount = 0;
      try {
        const call = await this.callModel
          .findById(liveCall.callId)
          .select("conversation")
          .lean();
        conversationCount = call?.conversation?.length || 0;
      } catch (error) {
        this.logger.error(
          `Error fetching conversation count for ${liveCall.callId}: ${error.message}`
        );
      }

      activeCalls.push({
        ...liveCall,
        conversationCount,
      });
    }

    // Sort by last update time (most recent first)
    return activeCalls.sort(
      (a, b) => b.lastUpdate.getTime() - a.lastUpdate.getTime()
    );
  }

  /**
   * Update call conversation in database
   */
  async updateCallConversation(conversationData: {
    roomName: string;
    timestamp: string;
    speaker: "agent" | "customer";
    message: string;
    intent?: string;
    confidence?: number;
    metadata?: any;
  }): Promise<any> {
    const {
      roomName,
      timestamp,
      speaker,
      message,
      intent,
      confidence,
      metadata,
    } = conversationData;

    this.logger.log(
      `💬 Updating conversation for room: ${roomName} - ${speaker}: ${message.substring(0, 50)}...`
    );

    try {
      // Helper to parse timestamp
      const parseTimestamp = (ts: string): Date => {
        if (/^\d+$/.test(ts)) {
          return new Date(parseInt(ts, 10));
        }
        return new Date(ts);
      };

      // Find the call by room name
      const cleanedRoomName = this.cleanRoomName(roomName);
      const call = await this.callModel.findOne({
        room: cleanedRoomName,
      });

      if (!call) {
        this.logger.warn(`⚠️ Call not found for room: ${roomName}`);
        return {
          success: false,
          message: "Call not found for this room",
        };
      }

      // Create conversation entry
      const conversationEntry = {
        timestamp: parseTimestamp(timestamp),
        speaker,
        message,
        intent,
        confidence,
        metadata,
      };

      // Add to conversation array
      await this.callModel.findByIdAndUpdate(
        call._id,
        {
          $push: {
            conversation: conversationEntry,
          },
        },
        { new: true }
      );

      this.logger.log(
        `✅ Conversation updated for call ${call._id} in room ${roomName}`
      );

      return {
        success: true,
        callId: (call._id as any).toString(),
        conversationCount: (call.conversation?.length || 0) + 1,
      };
    } catch (error) {
      this.logger.error(`Error updating call conversation: ${error.message}`);
      throw error;
    }
  }

  /**
   * Update call transcript in database
   */
  async updateCallTranscript(transcriptData: {
    roomName: string;
    phoneNumber: string;
    speaker: "agent" | "customer";
    text: string;
    isFinal?: boolean;
    metadata?: any;
  }): Promise<any> {
    const { roomName, phoneNumber, speaker, text, isFinal, metadata } =
      transcriptData;

    this.logger.log(
      `📝 Updating transcript for room: ${roomName} - ${speaker}: ${text.substring(0, 50)}...`
    );
    this.logger.log(
      `📝 Full transcript data: ${JSON.stringify(
        {
          roomName,
          phoneNumber,
          speaker,
          textLength: text.length,
        },
        null,
        2
      )}`
    );

    try {
      // Find the call by room name first, then by phone number as fallback
      this.logger.log(`🔍 Searching for call with room: ${roomName}`);

      // Debug: Check all calls in the database
      const allCalls = await this.callModel
        .find({})
        .select("room _id")
        .limit(10)
        .lean();
      this.logger.log(
        `📋 Sample calls in DB: ${JSON.stringify(
          allCalls.map((c) => ({ id: c._id, room: c.room })),
          null,
          2
        )}`
      );

      const cleanedRoomName = this.cleanRoomName(roomName);
      const call = await this.callModel.findOne({
        room: cleanedRoomName,
      });

      if (!call) {
        this.logger.error(
          `❌ Call not found for room: ${roomName} or phone: ${phoneNumber}`
        );
        return {
          success: false,
          message: "Call not found for this room or phone number",
        };
      }

      this.logger.log(`📞 Found call: ${call._id} for room: ${roomName}`);

      // Create transcript entry as formatted string
      const timestamp_str = new Date().toISOString();
      const transcriptEntry = `[${timestamp_str}] ${speaker}: ${text}`;

      // Push to transcript array
      const updateResult = await this.callModel.findByIdAndUpdate(
        call._id,
        {
          $push: {
            transcript: transcriptEntry,
          },
        },
        { new: true }
      );

      if (updateResult) {
        this.logger.log(
          `✅ Transcript updated for call ${call._id} in room ${roomName}`
        );
      } else {
        this.logger.error(
          `❌ Failed to update call ${call._id} with transcript`
        );
        return {
          success: false,
          message: "Failed to update call transcript",
        };
      }

      return {
        success: true,
        transcriptId: `transcript_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        callId: (call._id as any).toString(),
        transcriptCount: (call.transcript?.length || 0) + 1,
        roomName: roomName,
        phoneNumber: phoneNumber,
      };
    } catch (error) {
      this.logger.error(`❌ Error updating call transcript: ${error.message}`);
      this.logger.error(`❌ Stack trace: ${error.stack}`);
      throw error;
    }
  }

    /**
   * Save raw LLM HTTP logs (CALL / CHUNK records) for a call.
   * Called from /call-tracking/llm-logs endpoint.
   */
  async saveLlmHttpLogs(payload: {
    roomName: string;
    phoneNumber: string;
    logs: any[];
    timestamp?: string;
  }): Promise<{
    success: boolean;
    callId?: string;
    savedCount?: number;
    message?: string;
  }> {
    const { roomName, phoneNumber, logs, timestamp } = payload;

    this.logger.log(
      `🧠 Saving LLM HTTP logs for room=${roomName}, phone=${phoneNumber}, count=${logs?.length || 0}`,
    );

    if (!logs || !Array.isArray(logs) || logs.length === 0) {
      this.logger.warn(
        `⚠️ No logs provided for room=${roomName}, phone=${phoneNumber}`,
      );
      return {
        success: false,
        message: 'No logs to save',
      };
    }

    try {
      // Reuse your existing room-name cleaning logic
      const cleanedRoomName = this.cleanRoomName(roomName);

      // Try to find the call using your existing helper
      const call = await this.findCallByRoomOrPhone(
        cleanedRoomName,
        phoneNumber,
      );

      if (!call) {
        this.logger.warn(
          `⚠️ No call found for LLM logs. room=${cleanedRoomName}, phone=${phoneNumber}`,
        );
        return {
          success: false,
          message: 'Call not found for this room or phone number',
        };
      }

      const callId = (call._id as any).toString();

      // Transform logs into optimized structure (same as file-based endpoint)
      const now = new Date();
      const storedAt =
        timestamp && /^\d+$/.test(timestamp)
          ? new Date(parseInt(timestamp, 10))
          : timestamp
          ? new Date(timestamp)
          : now;

      // Extract common metadata from first log
      const firstLog = logs[0];
      const metadata = {
        callId,
        roomName: cleanedRoomName,
        phoneNumber,
        tag: firstLog?.tag || `${cleanedRoomName}:conv=unknown`,
        storedAt,
        totalEntries: logs.length,
      };

      // Transform logs to only include unique fields
      const optimizedEntries = logs.map((log: any) => {
        const entry: any = {
          type: log.type,
          rid: log.request_id, // Shortened from request_id to rid
          ts: log.ts,
        };

        // Only include payload for CALL type
        if (log.type === 'CALL' && log.payload) {
          entry.payload = log.payload;
        }

        // Only include chunk for CHUNK type
        if (log.type === 'CHUNK' && log.chunk) {
          entry.chunk = log.chunk;
        }

        return entry;
      });

      // Store optimized structure in a single update
      const result = await this.callModel.findByIdAndUpdate(
        callId,
        {
          $set: {
            llmLogs: {
              metadata,
              entries: optimizedEntries,
            },
          },
        },
        { new: true },
      );

      if (!result) {
        this.logger.error(
          `❌ Failed to update call ${callId} with LLM logs (call not found on update)`,
        );
        return {
          success: false,
          message: 'Failed to update call with LLM logs',
        };
      }

      this.logger.log(
        `✅ Stored optimized LLM logs: ${logs.length} entries with shared metadata for call ${callId}`,
      );

      return {
        success: true,
        callId,
        savedCount: logs.length,
      };
    } catch (error: any) {
      this.logger.error(
        `❌ Error saving LLM logs: ${error.message}`,
      );
      this.logger.error(error.stack);
      return {
        success: false,
        message: error.message,
      };
    }
  }

  /**
   * Process uploaded LLM log file (JSONL format, optionally gzipped)
   */
  async processLlmLogFile(params: {
    filePath: string;
    roomName: string;
    phoneNumber: string;
    compressed: boolean;
    timestamp?: string;
  }): Promise<{
    success: boolean;
    callId?: string;
    savedCount?: number;
    message?: string;
  }> {
    const { filePath, roomName, phoneNumber, compressed, timestamp } = params;

    this.logger.log(
      `🔄 Processing LLM log file: ${filePath} (compressed=${compressed})`,
    );

    try {
      // Find the call
      const cleanedRoomName = this.cleanRoomName(roomName);
      const call = await this.findCallByRoomOrPhone(
        cleanedRoomName,
        phoneNumber,
      );

      if (!call) {
        this.logger.warn(
          `⚠️ No call found for LLM log file. room=${cleanedRoomName}, phone=${phoneNumber}`,
        );

        // Cleanup uploaded file
        await this.deleteFile(filePath);

        return {
          success: false,
          message: 'Call not found for this room or phone number',
        };
      }

      const callId = (call._id as any).toString();

      // Parse file line by line (memory efficient)
      const logs = await this.parseLogFile(filePath, compressed);

      this.logger.log(`📊 Parsed ${logs.length} log records from file`);

      // Transform logs into optimized structure
      const now = new Date();
      const storedAt =
        timestamp && /^\d+$/.test(timestamp)
          ? new Date(parseInt(timestamp, 10))
          : timestamp
          ? new Date(timestamp)
          : now;

      // Extract common metadata from first log (all logs share same metadata)
      const firstLog = logs[0];
      const metadata = {
        callId,
        roomName: cleanedRoomName,
        phoneNumber,
        tag: firstLog?.tag || `${cleanedRoomName}:conv=unknown`,
        storedAt,
        totalEntries: logs.length,
      };

      // Transform logs to only include unique fields
      const optimizedEntries = logs.map((log: any) => {
        const entry: any = {
          type: log.type,
          rid: log.request_id, // Shortened from request_id to rid
          ts: log.ts,
        };

        // Only include payload for CALL type
        if (log.type === 'CALL' && log.payload) {
          entry.payload = log.payload;
        }

        // Only include chunk for CHUNK type
        if (log.type === 'CHUNK' && log.chunk) {
          entry.chunk = log.chunk;
        }

        return entry;
      });

      // Store optimized structure in a single update
      await this.callModel.findByIdAndUpdate(
        callId,
        {
          $set: {
            llmLogs: {
              metadata,
              entries: optimizedEntries,
            },
          },
        },
        { new: true },
      );

      const totalSaved = logs.length;

      this.logger.log(
        `💾 Saved optimized LLM logs: ${totalSaved} entries with shared metadata`,
      );

      // Cleanup uploaded file
      await this.deleteFile(filePath);

      this.logger.log(
        `✅ Successfully processed and stored ${totalSaved} LLM logs for call ${callId}`,
      );

      return {
        success: true,
        callId,
        savedCount: totalSaved,
      };
    } catch (error: any) {
      this.logger.error(
        `❌ Error processing LLM log file: ${error.message}`,
      );
      this.logger.error(error.stack);

      // Cleanup uploaded file on error
      await this.deleteFile(filePath);

      return {
        success: false,
        message: error.message,
      };
    }
  }

  /**
   * Parse JSONL log file (with optional gzip compression)
   * Returns array of parsed log objects
   */
  private async parseLogFile(
    filePath: string,
    compressed: boolean,
  ): Promise<any[]> {
    const logs: any[] = [];
    const fs = await import('fs');
    const zlib = await import('zlib');
    const readline = await import('readline');

    return new Promise((resolve, reject) => {
      try {
        let stream: any = fs.createReadStream(filePath);

        // Add gunzip if compressed
        if (compressed) {
          stream = stream.pipe(zlib.createGunzip());
        }

        const rl = readline.createInterface({
          input: stream,
          crlfDelay: Infinity,
        });

        let lineNumber = 0;

        rl.on('line', (line) => {
          lineNumber++;

          // Skip empty lines
          if (!line.trim()) {
            return;
          }

          try {
            const parsed = JSON.parse(line);

            // First line is metadata (export_type, tag, etc.) - skip it
            if (lineNumber === 1 && parsed.export_type === 'llm_logs') {
              this.logger.log(
                `📄 File metadata: tag=${parsed.tag}, count=${parsed.log_count}`,
              );
              return;
            }

            logs.push(parsed);
          } catch (parseError) {
            this.logger.warn(
              `⚠️ Failed to parse line ${lineNumber}: ${parseError.message}`,
            );
          }
        });

        rl.on('close', () => {
          resolve(logs);
        });

        rl.on('error', (error) => {
          reject(error);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Delete a file safely
   */
  private async deleteFile(filePath: string): Promise<void> {
    try {
      const fs = await import('fs');
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
        this.logger.log(`🗑️ Deleted file: ${filePath}`);
      }
    } catch (error) {
      this.logger.warn(
        `⚠️ Failed to delete file ${filePath}: ${error.message}`,
      );
    }
  }

  /**
   * Update call with batch transcripts
   */
  async updateCallBatchTranscripts(batchTranscriptData: {
    roomName: string;
    phoneNumber: string;
    timestamp: string;
    transcripts: Array<{
      speaker: "agent" | "customer";
      text: string;
      isFinal?: boolean;
      segmentId?: string;
      transcribedTrackId?: string;
      startTime?: number;
      endTime?: number;
      metadata?: any;
    }>;
  }): Promise<any> {
    const { roomName, phoneNumber, timestamp, transcripts } =
      batchTranscriptData;

    this.logger.log(
      `📝 Updating batch transcripts for room: ${roomName} - ${transcripts.length} transcripts`
    );
    this.logger.log(
      `📝 Full batch transcript data: ${JSON.stringify(
        {
          roomName,
          phoneNumber,
          transcriptCount: transcripts.length,
          timestamp,
        },
        null,
        2
      )}`
    );

    try {
      // Helper to parse timestamp
      const parseTimestamp = (ts: string): Date => {
        if (/^\d+$/.test(ts)) {
          return new Date(parseInt(ts, 10));
        }
        return new Date(ts);
      };

      // Find the call by room name first, then by phone number as fallback
      const cleanedRoomName = this.cleanRoomName(roomName);
      let call = await this.callModel.findOne({
        room: cleanedRoomName,
      });

      if (!call) {
        this.logger.warn(
          `⚠️ Call not found for room: ${roomName}, trying to find by phone: ${phoneNumber}`
        );

        // Try to find by phone number for recent calls
        const callByPhone = await this.callModel
          .findOne({
            $or: [
              { status: "in_progress" },
              { status: "completed" },
              { status: "failed" },
            ],
          })
          .populate("contact", "phone")
          .exec();

        if (callByPhone) {
          const contact = callByPhone.contact as any;
          if (contact && this.phoneNumbersMatch(contact.phone, phoneNumber)) {
            this.logger.log(`📞 Found call by phone number: ${contact.phone} matches ${phoneNumber}`);
            call = callByPhone;
          } else {
            call = null;
          }
        }
      }

      if (!call) {
        this.logger.error(
          `❌ Call not found for room: ${roomName} or phone: ${phoneNumber}`
        );
        return {
          success: false,
          message: "Call not found for this room or phone number",
        };
      }

      this.logger.log(`📞 Found call: ${call._id} for room: ${roomName}`);

      // Process all transcripts and build array of formatted strings
      const transcriptEntries: string[] = transcripts.map(
        (transcript, index) => {
          // Use individual transcript timestamp if available, otherwise use batch timestamp
          let transcriptTimestamp = parseTimestamp(timestamp);

          if (transcript.metadata && transcript.metadata.timestamp) {
            try {
              transcriptTimestamp = parseTimestamp(
                transcript.metadata.timestamp
              );
            } catch (e) {
              this.logger.warn(
                `⚠️ Invalid timestamp in transcript ${index}, using batch timestamp`
              );
            }
          }

          const timestamp_str = transcriptTimestamp.toISOString();
          return `[${timestamp_str}] ${transcript.speaker}: ${transcript.text}`;
        }
      );

      this.logger.log(
        `📝 Processing ${transcriptEntries.length} transcript entries`
      );

      // Push all transcripts to array
      const updateResult = await this.callModel.findByIdAndUpdate(
        call._id,
        {
          $push: {
            transcript: { $each: transcriptEntries },
          },
        },
        { new: true }
      );

      if (updateResult) {
        this.logger.log(
          `✅ Batch transcripts updated for call ${call._id} in room ${roomName} - ${transcriptEntries.length} transcripts`
        );

        // Log some sample transcripts for debugging
        const sampleTranscripts = transcriptEntries.slice(0, 3);
        this.logger.log(
          `📝 Sample transcripts: ${JSON.stringify(sampleTranscripts, null, 2)}`
        );
      } else {
        this.logger.error(
          `❌ Failed to update call ${call._id} with transcripts`
        );
      }

      return {
        success: true,
        callId: (call._id as any).toString(),
        transcriptCount: transcriptEntries.length,
        roomName: roomName,
        phoneNumber: phoneNumber,
      };
    } catch (error) {
      this.logger.error(
        `❌ Error updating batch transcripts: ${error.message}`
      );
      this.logger.error(`❌ Stack trace: ${error.stack}`);
      throw error;
    }
  }

  /**
   * Simple transcript update - accepts any data and saves as string
   */
  async updateCallTranscriptSimple(transcriptData: any): Promise<any> {
    try {
      this.logger.log(
        `📝 Simple transcript update: ${JSON.stringify(transcriptData, null, 2)}`
      );

      const { roomName, phoneNumber } = transcriptData;

      // Find the call by room name first, then by phone number as fallback
      const cleanedRoomName = this.cleanRoomName(roomName);
      let call = await this.callModel.findOne({
        room: cleanedRoomName,
      });

      if (!call) {
        this.logger.warn(
          `⚠️ Call not found for room: ${roomName}, trying to find by phone: ${phoneNumber}`
        );

        // Try to find by phone number for recent calls
        const calls = await this.callModel
          .find({
            $or: [
              { status: "in_progress" },
              { status: "completed" },
              { status: "failed" },
              { status: "starting" },
              { status: "participant_joined" },
            ],
          })
          .populate("contact", "phone")
          .exec();

        // Find the call with matching phone number
        for (const potentialCall of calls) {
          const contact = potentialCall.contact as any;
          if (contact && this.phoneNumbersMatch(contact.phone, phoneNumber)) {
            call = potentialCall;
            this.logger.log(`📞 Found call by phone number: ${contact.phone} matches ${phoneNumber}`);
            break;
          }
        }
      }

      if (!call) {
        this.logger.error(
          `❌ Call not found for room: ${roomName} or phone: ${phoneNumber}`
        );
        return {
          success: false,
          message: "Call not found for this room or phone number",
        };
      }

      this.logger.log(`📞 Found call: ${call._id} for room: ${roomName}`);

      // Convert transcript data to string and push to array
      const transcriptString = JSON.stringify(transcriptData, null, 2);

      // Push to transcript array
      const updateResult = await this.callModel.findByIdAndUpdate(
        call._id,
        {
          $push: {
            transcript: transcriptString,
          },
        },
        { new: true }
      );

      if (updateResult) {
        this.logger.log(
          `✅ Simple transcript updated for call ${call._id} in room ${roomName}`
        );
      } else {
        this.logger.error(
          `❌ Failed to update call ${call._id} with transcript`
        );
      }

      return {
        success: true,
        callId: (call._id as any).toString(),
        roomName: roomName,
        phoneNumber: phoneNumber,
      };
    } catch (error) {
      this.logger.error(
        `❌ Error updating simple transcript: ${error.message}`
      );
      this.logger.error(`❌ Stack trace: ${error.stack}`);
      throw error;
    }
  }

  /**
   * Get transcripts for a specific call
   */
  async getCallTranscripts(callId: string): Promise<any> {
    try {
      this.logger.log(`📝 Getting transcripts for call: ${callId}`);

      const call = await this.callModel
        .findById(callId)
        .select("transcript")
        .exec();

      if (!call) {
        this.logger.warn(`⚠️ Call not found: ${callId}`);
        return {
          success: false,
          message: "Call not found",
        };
      }

      const transcripts = call.transcript || [];

      this.logger.log(
        `📝 Found ${transcripts.length} transcripts for call ${callId}`
      );

      return {
        success: true,
        callId: callId,
        transcripts: transcripts,
        transcriptCount: transcripts.length,
      };
    } catch (error) {
      this.logger.error(`❌ Error getting call transcripts: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get call analytics
   */
  async getCallAnalytics(timeframe: "1h" | "24h" | "7d" | "30d"): Promise<any> {
    const now = new Date();
    let startDate: Date;

    switch (timeframe) {
      case "1h":
        startDate = new Date(now.getTime() - 60 * 60 * 1000);
        break;
      case "24h":
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case "7d":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "30d":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
    }

    // Get database statistics
    const [totalCalls, completedCalls, failedCalls, inProgressCalls] =
      await Promise.all([
        this.callModel.countDocuments({
          createdAt: { $gte: startDate },
        }),
        this.callModel.countDocuments({
          status: "completed",
          completedAt: { $gte: startDate },
        }),
        this.callModel.countDocuments({
          status: "failed",
          completedAt: { $gte: startDate },
        }),
        this.callModel.countDocuments({
          status: "in_progress",
        }),
      ]);

    // Calculate live statistics
    const liveCalls = Array.from(this.liveCallsMap.values());
    const liveStats = {
      active: liveCalls.length,
      inProgress: liveCalls.filter((call) => call.status === "in_progress")
        .length,
      completed: liveCalls.filter((call) => call.status === "completed").length,
      failed: liveCalls.filter((call) => call.status === "failed").length,
    };

    return {
      timeframe,
      period: {
        start: startDate.toISOString(),
        end: now.toISOString(),
      },
      database: {
        total: totalCalls,
        completed: completedCalls,
        failed: failedCalls,
        inProgress: inProgressCalls,
        successRate:
          totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 100) : 0,
      },
      live: liveStats,
      memory: {
        liveCallsCount: this.liveCallsMap.size,
      },
    };
  }

  /**
   * Fallback method to update call with S3 URL when normal tracking fails
   */
  private async fallbackUpdateCallWithS3Url(
    phoneNumber: string,
    s3Url: string,
    roomName?: string
  ): Promise<void> {
    try {
      this.logger.log(
        `🔄 Fallback: Looking for recent call with phone ${phoneNumber}${roomName ? ` and room ${roomName}` : ""}`
      );

      // Try multiple strategies to find the call
      let recentCall: any = null;

      // Strategy 1: Find by room name if provided
      if (roomName) {
        const cleanedRoomName = this.cleanRoomName(roomName);
        recentCall = await this.callModel
          .findOne({ room: cleanedRoomName })
          .populate("contact", "phone")
          .sort({ createdAt: -1 })
          .exec();

        if (recentCall) {
          this.logger.log(
            `🎵 Fallback Strategy 1: Found call by room name: ${cleanedRoomName}`
          );
        }
      }

      // Strategy 2: Find the most recent call with this phone number that doesn't have an S3 URL
      if (!recentCall) {
        const calls = await this.callModel
          .find({
            $or: [
              { status: "completed" },
              { status: "in_progress" },
              { status: "participant_joined" },
              { status: "scheduled" },
            ],
          })
          .populate("contact", "phone")
          .sort({ createdAt: -1 })
          .limit(10)
          .exec();

        // Find the first call matching the phone number
        for (const call of calls) {
          const contact = call.contact as any;
          if (contact && this.phoneNumbersMatch(contact.phone, phoneNumber) && !call.s3Url) {
            recentCall = call;
            this.logger.log(
              `🎵 Fallback Strategy 2: Found call by phone number: ${contact.phone} matches ${phoneNumber}`
            );
            break;
          }
        }
      }

      if (recentCall) {
        const contact = recentCall.contact as any;
        this.logger.log(
          `🎵 Fallback: Found call ${recentCall._id} to update with S3 URL`
        );

        const updateData: any = {
          s3Url: s3Url,
          updatedAt: new Date(),
        };

        // Only update status and completedAt if not already completed
        if (recentCall.status !== "completed") {
          updateData.status = "completed";
          updateData.completedAt = new Date();
        }

        // Update room name if not set
        if (roomName && !recentCall.room) {
          updateData.room = this.cleanRoomName(roomName);
        }

        await this.callModel.findByIdAndUpdate(recentCall._id, updateData, {
          new: true,
        });

        this.logger.log(
          `✅ Fallback: Successfully updated call ${recentCall._id} with S3 URL: ${s3Url}`
        );
      } else {
        this.logger.warn(
          `⚠️ Fallback: No recent call found for phone ${phoneNumber}`
        );
      }
    } catch (error) {
      this.logger.error(`❌ Fallback update failed: ${error.message}`);
    }
  }

  /**
   * Helper methods
   */
  private async findCallByRoomOrPhone(
    roomName: string,
    phoneNumber: string
  ): Promise<CallDocument | null> {
    try {
      // First try to find by room name (most specific)
      const cleanedRoomName = this.cleanRoomName(roomName);
      const callByRoom = await this.callModel
        .findOne({
          room: cleanedRoomName,
        })
        .populate("contact", "phone")
        .exec();

      if (callByRoom) {
        this.logger.log(`📞 Found call by room name: ${cleanedRoomName}`);
        return callByRoom;
      }

      // Fallback to finding by phone number for recent calls
      const callByPhone = await this.callModel
        .findOne({
          $or: [
            { status: "in_progress" },
            { status: "scheduled" },
            { status: "participant_joined" },
            { status: "audio_connected" },
            { status: "starting" },
            { status: "ringing" },
            { status: "answered" },
          ],
        })
        .populate("contact", "phone")
        .exec();

      // Check if the found call matches the phone number
      if (callByPhone) {
        const contact = callByPhone.contact as any;
        if (contact && this.phoneNumbersMatch(contact.phone, phoneNumber)) {
          this.logger.log(
            `📞 Found call by phone number: ${contact.phone} matches ${phoneNumber}`
          );
          return callByPhone;
        } else {
          this.logger.warn(
            `📞 Found call but phone number doesn't match: ${contact?.phone} != ${phoneNumber} ` +
            `(normalized: ${this.normalizePhoneNumber(contact?.phone || '')} vs ${this.normalizePhoneNumber(phoneNumber)})`
          );
          return null;
        }
      }

      return callByPhone;
    } catch (error) {
      this.logger.error(`Error finding call: ${error.message}`);
      return null;
    }
  }

  private async updateDatabaseCall(
    liveCall: LiveCallData,
    status: string,
    errorMessage?: string,
    s3Url?: string
  ): Promise<void> {
    try {
      // Map tracking statuses to database statuses for the main call record
      let dbStatus: string;
      switch (status) {
        // Initial states
        case "starting":
        case "scheduled":
          dbStatus = "scheduled";
          break;

        // Connection states
        case "participant_joined":
          dbStatus = "participant_joined";
          break;
        case "audio_connected":
          dbStatus = "audio_connected";
          break;
        case "in_progress":
        case "ringing":
        case "answered":
          dbStatus = "in_progress";
          break;

        // Completion states
        case "completed":
          dbStatus = "completed";
          break;
        case "failed":
        case "cancelled":
        case "timeout":
        case "network_error":
        case "sip_error":
        case "busy":
        case "no_answer":
        case "invalid_number":
          dbStatus = "failed";
          break;

        // Disconnection states
        case "participant_disconnected":
        case "session_ended":
          dbStatus = "participant_disconnected";
          break;

        default:
          dbStatus = status; // fallback - use the original status
          this.logger.warn(
            `⚠️ Unknown status received: ${status}, using as-is`
          );
      }

      const updateData: any = {
        status: dbStatus,
        updatedAt: new Date(),
      };

      // Add S3 URL if provided
      if (s3Url) {
        updateData.s3Url = s3Url;
        this.logger.log(`🎵 Adding S3 URL to call record: ${s3Url}`);

        // If call is already completed, trigger transcription and analytics
        // This handles the case where S3 URL is added after status is already "completed"
        if (dbStatus === "completed" || status === "completed") {
          // Fetch the call to check current state
          const existingCall = await this.callModel
            .findById(liveCall.callId)
            .exec();

          if (existingCall) {
            // Queue for transcription and analytics if not already processed
            if (
              !existingCall.analytics ||
              existingCall.analytics.status !== "completed"
            ) {
              // Use updateOne to avoid validation issues with required fields
              await this.callModel.updateOne(
                { _id: liveCall.callId },
                {
                  $set: {
                    "analytics.status": "pending",
                    "analytics.queuedAt": new Date(),
                  },
                }
              );
              this.logger.log(
                `✅ Queued completed call ${liveCall.callId} for transcription and analytics processing`
              );
            }

            // If call has a template, trigger template processing
            if (
              existingCall.templateId &&
              !existingCall.templateProcessing?.callinsightsCallId
            ) {
              this.logger.log(
                `🔄 S3 URL added to completed call ${liveCall.callId} with template ${existingCall.templateId}. Triggering template processing...`
              );
              this.processTemplateForCall(
                liveCall.callId,
                existingCall.templateId,
                s3Url
              ).catch((error) => {
                this.logger.error(
                  `❌ Failed to process template for call ${liveCall.callId}: ${error.message}`
                );
              });
            }
          }
        }
      }

      if (status === "in_progress" && liveCall.startTime) {
        const startTime = new Date(liveCall.startTime);
        if (!isNaN(startTime.getTime())) {
          updateData.startedAt = startTime;
        }
      }

      if (
        (status === "completed" ||
          status === "failed" ||
          status === "participant_disconnected") &&
        liveCall.endTime
      ) {
        const endTime = new Date(liveCall.endTime);
        if (!isNaN(endTime.getTime())) {
          updateData.completedAt = endTime;

          if (liveCall.duration) {
            updateData.duration = liveCall.duration;
          }

          if (
            (status === "failed" || status === "participant_disconnected") &&
            errorMessage
          ) {
            updateData.notes = `Failed: ${errorMessage}`;
          }
        }
      }

      this.logger.log(
        `📊 About to update database call ${liveCall.callId} with data: ${JSON.stringify(updateData)}`
      );

      // Debug S3 URL in update data
      if (updateData.s3Url) {
        this.logger.log(
          `🎵 S3 URL will be saved to database: ${updateData.s3Url}`
        );
      } else {
        this.logger.log(`⚠️ No S3 URL in update data`);
      }

      const result = await this.callModel.findByIdAndUpdate(
        liveCall.callId,
        updateData,
        { new: true }
      );

      if (result) {
        this.logger.log(
          `✅ Successfully updated database call ${liveCall.callId} with tracking status: ${status} -> db status: ${dbStatus}`
        );

        // If call is completed with S3 URL, always send to callinsights for transcription
        // After transcription completes, API tools will be triggered automatically
        if (status === "completed" && (result.s3Url || s3Url)) {
          const finalS3Url = result.s3Url || s3Url;
          if (finalS3Url) {
            // Check if transcription already exists
            const hasExistingTranscription =
              result.templateProcessing?.transcription &&
              (Array.isArray(result.templateProcessing.transcription)
                ? result.templateProcessing.transcription.length > 0
                : true);

            if (hasExistingTranscription) {
              this.logger.log(
                `✅ Call ${liveCall.callId} already has transcription. Skipping transcription and triggering API tools directly...`
              );

              // Transcription already exists, trigger API tools directly
              this.apiToolsService
                .executeToolsForTrigger(String(liveCall.callId), "call.end")
                .catch((error) => {
                  this.logger.error(
                    `❌ Failed to execute API tools for call ${liveCall.callId}: ${error.message}`
                  );
                });
            } else {
              this.logger.log(
                `🔄 Call ${liveCall.callId} is completed with S3 URL. Sending to callinsights for transcription...`
              );

              // Always send to callinsights for transcription
              // If templateId exists, use it; otherwise use transcription-only endpoint
              if (result.templateId) {
                // Process with template (includes transcription)
                // After transcription completes, API tools will be triggered
                this.processTemplateForCall(
                  liveCall.callId,
                  result.templateId,
                  finalS3Url
                ).catch((error) => {
                  this.logger.error(
                    `❌ Failed to process template for call ${liveCall.callId}: ${error.message}`
                  );
                });
              } else {
                // No template - use transcription-only endpoint
                this.processForTranscriptionOnly(
                  liveCall.callId,
                  finalS3Url,
                  result.contact ? (result.contact as any)?.phone : undefined
                ).catch((error) => {
                  this.logger.error(
                    `❌ Failed to process transcription for call ${liveCall.callId}: ${error.message}`
                  );
                });
              }
            }
          }
        }
      } else {
        this.logger.error(
          `❌ Failed to update database call ${liveCall.callId} - call not found in database`
        );
      }
    } catch (error) {
      this.logger.error(`❌ Error updating database call: ${error.message}`);
      this.logger.error(`Stack trace: ${error.stack}`);
    }
  }

  /**
   * Process call for transcription only (without template)
   * After transcription completes, trigger API tools
   */
  private async processForTranscriptionOnly(
    callId: string,
    s3Url: string,
    phoneNumber?: string
  ): Promise<void> {
    try {
      this.logger.log(
        `🚀 Processing call ${callId} for transcription only (no template) using S3 URL: ${s3Url}`
      );

      // Initialize transcription processing
      const call = await this.callModel.findById(callId);
      if (!call) {
        throw new Error(`Call ${callId} not found`);
      }

      // Use updateOne to avoid validation issues with required fields
      await this.callModel.updateOne(
        { _id: callId },
        {
          $set: {
            "templateProcessing.processingStatus": "pending",
          },
        }
      );

      // Call callinsights transcription-only endpoint via response templates service
      // We'll need to add a method to ResponseTemplatesService to expose this
      const result =
        await this.responseTemplatesService.processForTranscriptionOnly(
          callId,
          s3Url,
          phoneNumber
        );

      // Update call with processing info using updateOne to avoid validation issues
      await this.callModel.updateOne(
        { _id: callId },
        {
          $set: {
            "templateProcessing.callinsightsCallId": result.callDetailsId,
            "templateProcessing.processingStatus": result.processingStatus,
          },
        }
      );

      this.logger.log(
        `✅ Successfully triggered transcription processing for call ${callId}. Polling for completion...`
      );

      // Poll for transcription completion and trigger API tools when done
      this.pollForTranscriptionAndTriggerApiTools(callId).catch((error) => {
        this.logger.error(
          `❌ Error polling transcription for call ${callId}: ${error.message}`
        );
      });
    } catch (error: any) {
      this.logger.error(
        `❌ Error processing transcription for call ${callId}: ${error.message}`
      );
      // Don't throw - we don't want to fail the status update if transcription processing fails
    }
  }

  /**
   * Process call with template from callinsights API
   * After transcription completes, trigger API tools
   */
  private async processTemplateForCall(
    callId: string,
    templateId: string,
    s3Url: string
  ): Promise<void> {
    try {
      this.logger.log(
        `🚀 Processing call ${callId} with template ${templateId} using S3 URL: ${s3Url}`
      );

      await this.responseTemplatesService.processCallWithTemplate(
        callId,
        templateId
      );

      this.logger.log(
        `✅ Successfully triggered template processing for call ${callId}. Polling for transcription completion...`
      );

      // Poll for transcription completion and trigger API tools when done
      this.pollForTranscriptionAndTriggerApiTools(callId).catch((error) => {
        this.logger.error(
          `❌ Error polling transcription for call ${callId}: ${error.message}`
        );
      });
    } catch (error: any) {
      this.logger.error(
        `❌ Error processing template for call ${callId}: ${error.message}`
      );
      // Don't throw - we don't want to fail the status update if template processing fails
    }
  }

  /**
   * Poll callinsights for transcription completion and trigger API tools when done
   */
  private async pollForTranscriptionAndTriggerApiTools(
    callId: string
  ): Promise<void> {
    const maxAttempts = 60; // Poll for up to 5 minutes (60 * 5 seconds)
    const maxConsecutiveErrors = 5; // Stop after 5 consecutive errors
    let attempts = 0;
    let consecutiveErrors = 0;

    const pollInterval = setInterval(async () => {
      attempts++;
      try {
        const call = await this.callModel.findById(callId);
        if (!call || !call.templateProcessing?.callinsightsCallId) {
          if (attempts >= 10) {
            // Wait a bit for callinsights call ID to be set
            clearInterval(pollInterval);
            this.logger.warn(
              `⏱️ Call ${callId} does not have callinsights call ID after ${attempts} attempts`
            );
          }
          return;
        }

        // Check if this is transcription-only (no templateId) or template-based
        const isTranscriptionOnly = !call.templateProcessing?.templateId;

        let status: any;
        if (isTranscriptionOnly) {
          // Use transcription-only status endpoint
          status =
            await this.responseTemplatesService.getTranscriptionStatus(callId);
          this.logger.log(
            `📊 Poll attempt ${attempts}/${maxAttempts} for call ${callId} (transcription-only): status=${status.status}, processingStatus=${status.processingStatus}, hasTranscription=${!!status.transcription}`
          );
        } else {
          // Use template-based status endpoint
          status =
            await this.responseTemplatesService.getCallProcessingStatus(callId);
          this.logger.log(
            `📊 Poll attempt ${attempts}/${maxAttempts} for call ${callId} (template-based): processingStatus=${status.processingStatus}, hasTranscription=${!!status.transcription}`
          );
        }

        // Check if transcription is complete
        // status.status === 1 means completed (from call processing API)
        // status.processingStatus === "completed" means completed (from template processing API)
        // If transcription exists, treat as completed even if status is 0
        const hasTranscription =
          status.transcription &&
          (Array.isArray(status.transcription)
            ? status.transcription.length > 0
            : true);

        const isCompleted =
          hasTranscription ||
          status.status === 1 ||
          status.processingStatus === "completed";

        if (isCompleted) {
          clearInterval(pollInterval);
          this.logger.log(
            `✅ Transcription completed for call ${callId} (status: ${status.status}, processingStatus: ${status.processingStatus}). Triggering API tools...`
          );

          // Update call with transcription data if available
          // Filter to only store Merged Transcript
          if (status.transcription) {
            let filteredTranscription = status.transcription;
            if (Array.isArray(status.transcription)) {
              const mergedTranscript = status.transcription.find(
                (t: any) => t.model === "Merged Transcript"
              );
              if (mergedTranscript) {
                filteredTranscription = [mergedTranscript];
              }
            }

            // Use updateOne to avoid validation issues with required fields
            await this.callModel.updateOne(
              { _id: call._id },
              {
                $set: {
                  "templateProcessing.transcription": filteredTranscription,
                  "templateProcessing.analytics": status.analytics,
                },
              }
            );
          }

          // Trigger API tools after transcription completes
          // API tools will extract values from transcript using ChatGPT and make API calls
          this.apiToolsService
            .executeToolsForTrigger(String(callId), "call.end")
            .catch((error) => {
              this.logger.error(
                `Failed to execute API tools after transcription: ${error.message}`
              );
            });
        } else if (status.processingStatus === "failed") {
          clearInterval(pollInterval);
          this.logger.error(
            `❌ Transcription failed for call ${callId}: ${status.error || "Unknown error"}`
          );
        } else if (attempts >= maxAttempts) {
          clearInterval(pollInterval);
          this.logger.warn(
            `⏱️ Transcription polling timeout for call ${callId} after ${maxAttempts} attempts`
          );
        }

        // Reset consecutive errors on success
        consecutiveErrors = 0;
      } catch (error: any) {
        consecutiveErrors++;
        this.logger.error(
          `Error polling transcription status for call ${callId} (attempt ${attempts}, consecutive errors: ${consecutiveErrors}): ${error.message}`
        );

        // Stop polling after too many consecutive errors (likely API is down or broken)
        if (consecutiveErrors >= maxConsecutiveErrors) {
          clearInterval(pollInterval);
          this.logger.error(
            `❌ Stopping transcription polling for call ${callId} after ${maxConsecutiveErrors} consecutive errors. ` +
            `Callinsights API may be unavailable or misconfigured.`
          );
          return;
        }

        if (attempts >= maxAttempts) {
          clearInterval(pollInterval);
        }
      }
    }, 5000); // Poll every 5 seconds
  }

  /**
   * Store status log with exact status and timestamp
   */
  private async storeStatusLog(
    callId: string,
    status: string,
    timestamp: string,
    metadata: {
      roomName?: string;
      phoneNumber?: string;
      participantId?: string;
      duration?: number;
      errorMessage?: string;
      metadata?: any;
      source: string;
    }
  ): Promise<void> {
    try {
      // Only store if we have a valid call ID (not temp)
      if (callId.startsWith("temp_")) {
        return;
      }

      // Parse and validate timestamp
      // Handle both ISO string and millisecond timestamps from Python agent
      let parsedTimestamp: Date;
      if (typeof timestamp === "string" && /^\d+$/.test(timestamp)) {
        // Millisecond timestamp as string (from Python agent)
        parsedTimestamp = new Date(parseInt(timestamp, 10));
      } else {
        // ISO string or other format
        parsedTimestamp = new Date(timestamp);
      }

      if (isNaN(parsedTimestamp.getTime())) {
        this.logger.warn(
          `Invalid timestamp received: ${timestamp}, using current time`
        );
        parsedTimestamp = new Date();
      }

      const statusLog = new this.callStatusLogModel({
        call: callId,
        status,
        timestamp: parsedTimestamp,
        roomName: metadata.roomName,
        phoneNumber: metadata.phoneNumber,
        participantId: metadata.participantId,
        duration: metadata.duration,
        errorMessage: metadata.errorMessage,
        metadata: metadata.metadata,
        source: metadata.source,
      });

      await statusLog.save();
      this.logger.debug(
        `📝 Stored status log: ${status} for call ${callId} at ${parsedTimestamp.toISOString()}`
      );
    } catch (error) {
      this.logger.error(`Error storing status log: ${error.message}`);
    }
  }

  private cleanupCall(roomName: string): void {
    this.liveCallsMap.delete(roomName);

    // Clean up mapping references
    for (const [callId, room] of this.callIdToRoomMap.entries()) {
      if (room === roomName) {
        this.callIdToRoomMap.delete(callId);
        break;
      }
    }

    for (const [phone, room] of this.phoneToRoomMap.entries()) {
      if (room === roomName) {
        this.phoneToRoomMap.delete(phone);
        break;
      }
    }

    this.logger.log(`🧹 Cleaned up tracking data for room: ${roomName}`);
  }

  private getCallIdByRoom(roomName: string): string | null {
    const liveCall = this.liveCallsMap.get(roomName);
    return liveCall ? liveCall.callId : null;
  }

  private generateTempId(): string {
    return `temp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get status history for a call
   */
  async getCallStatusHistory(callId: string): Promise<any[]> {
    try {
      const statusLogs = await this.callStatusLogModel
        .find({ call: callId })
        .sort({ timestamp: -1 })
        .lean();

      return statusLogs.map((log) => ({
        id: log._id,
        status: log.status,
        timestamp: log.timestamp,
        roomName: log.roomName,
        phoneNumber: log.phoneNumber,
        participantId: log.participantId,
        duration: log.duration,
        errorMessage: log.errorMessage,
        metadata: log.metadata,
        source: log.source,
      }));
    } catch (error) {
      this.logger.error(`Error getting status history: ${error.message}`);
      return [];
    }
  }

  /**
   * Get status history for a call by room name
   */
  async getCallStatusHistoryByRoom(roomName: string): Promise<any[]> {
    try {
      const statusLogs = await this.callStatusLogModel
        .find({ roomName })
        .sort({ timestamp: -1 })
        .lean();

      return statusLogs.map((log) => ({
        id: log._id,
        status: log.status,
        timestamp: log.timestamp,
        roomName: log.roomName,
        phoneNumber: log.phoneNumber,
        participantId: log.participantId,
        duration: log.duration,
        errorMessage: log.errorMessage,
        metadata: log.metadata,
        source: log.source,
      }));
    } catch (error) {
      this.logger.error(
        `Error getting status history by room: ${error.message}`
      );
      return [];
    }
  }
}
