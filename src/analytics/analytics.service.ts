import { Injectable, BadRequestException, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Call, CallDocument } from "../entities/call.entity";
import { Cron, CronExpression } from "@nestjs/schedule";
import { TranscriptionService } from "./transcription.service";
import { ChatGPTAnalysisService } from "./chatgpt-analysis.service";
import { ApiToolsService } from "../api-tools/api-tools.service";

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private isProcessing = false;
  private readonly MAX_CONCURRENT_WORKERS = 10;
  private activeWorkers = 0;

  constructor(
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    private transcriptionService: TranscriptionService,
    private chatGPTAnalysisService: ChatGPTAnalysisService,
    private apiToolsService: ApiToolsService
  ) {}

  /**
   * Manually trigger transcription and analytics for a specific call
   */
  async triggerCallAnalysis(
    callId: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const call = await this.callModel.findById(callId).exec();

      if (!call) {
        return { success: false, message: `Call ${callId} not found` };
      }

      if (!call.s3Url) {
        return {
          success: false,
          message: `Call ${callId} does not have an S3 URL`,
        };
      }

      // Mark call for processing
      call.analytics = {
        ...call.analytics,
        status: "pending",
        queuedAt: new Date(),
      };
      await call.save();

      this.logger.log(
        `✅ Manually queued call ${callId} for transcription and analytics`
      );
      return {
        success: true,
        message: `Call ${callId} queued for transcription and analytics`,
      };
    } catch (error) {
      this.logger.error(
        `Error triggering analysis for call ${callId}: ${error.message}`
      );
      return { success: false, message: error.message };
    }
  }

  /**
   * Manually trigger transcription and analytics for a call by S3 URL
   */
  async triggerCallAnalysisByS3Url(
    s3Url: string
  ): Promise<{ success: boolean; message: string; callId?: string }> {
    try {
      const call = await this.callModel.findOne({ s3Url }).exec();

      if (!call) {
        return {
          success: false,
          message: `Call with S3 URL ${s3Url} not found`,
        };
      }

      // Mark call for processing
      call.analytics = {
        ...call.analytics,
        status: "pending",
        queuedAt: new Date(),
      };
      await call.save();

      this.logger.log(
        `✅ Manually queued call ${call._id} (S3 URL: ${s3Url}) for transcription and analytics`
      );
      return {
        success: true,
        message: `Call ${call._id} queued for transcription and analytics`,
        callId: String(call._id),
      };
    } catch (error) {
      this.logger.error(
        `Error triggering analysis for S3 URL ${s3Url}: ${error.message}`
      );
      return { success: false, message: error.message };
    }
  }

  async queueCallsForAnalysis(
    brandId: string,
    startDate: string,
    endDate: string,
    minDuration: number = 60 // minimum duration in seconds (default 1 minute)
  ) {
    // First, log all calls in the database for this brand
    const allCalls = await this.callModel
      .find({ brand: new Types.ObjectId(brandId) })
      .limit(5);
    console.log("🔍 Sample of ALL calls in database for this brand:");
    allCalls.forEach((call) => {
      console.log(
        `  - Call ${call._id}: status=${call.status}, duration=${call.duration}, createdAt=${(call as any).createdAt}`
      );
    });

    const totalCount = await this.callModel.countDocuments({
      brand: new Types.ObjectId(brandId),
    });
    console.log(`📊 Total calls for brand: ${totalCount}`);

    // Fetch calls in the date range with duration > minDuration
    const filter: any = {
      brand: new Types.ObjectId(brandId),
      // status: 'completed',
      // duration: { $gte: minDuration },
      createdAt: {
        $gte: new Date(startDate),
        $lte: new Date(endDate),
      },
    };

    console.log(
      "🔍 Searching for calls with filter:",
      JSON.stringify(filter, null, 2)
    );

    const calls = await this.callModel.find(filter);

    console.log(`📊 Found ${calls.length} calls matching filter`);

    if (calls.length === 0) {
      return {
        message:
          "No calls found in the specified date range with minimum duration",
        totalCalls: 0,
        queuedCount: 0,
        alreadyAnalyzed: 0,
      };
    }

    console.log(`📊 Queueing ${calls.length} calls for analysis...`);

    let queuedCount = 0;
    let alreadyAnalyzed = 0;

    for (const call of calls) {
      // Skip if already analyzed or already queued
      if (call.analytics?.status === "completed") {
        alreadyAnalyzed++;
        console.log(`⏭️  Skipping already analyzed call ${call._id}`);
        continue;
      }

      if (
        call.analytics?.status === "pending" ||
        call.analytics?.status === "processing"
      ) {
        console.log(`⏭️  Call ${call._id} already in queue`);
        continue;
      }

      // Queue the call for analysis
      call.analytics = {
        status: "pending",
        queuedAt: new Date(),
      };

      await call.save();
      queuedCount++;
    }

    console.log(
      `📊 Queued ${queuedCount} calls for analysis (${alreadyAnalyzed} already analyzed)`
    );

    return {
      message: "Calls queued for analysis",
      totalCalls: calls.length,
      queuedCount: queuedCount,
      alreadyAnalyzed: alreadyAnalyzed,
    };
  }

  // Cron job to process queued calls - runs every 10 seconds
  // NOTE: This is now disabled - transcription is handled by callinsights API
  // Calls are sent to callinsights when they complete, and API tools are triggered after transcription
  // @Cron(CronExpression.EVERY_10_SECONDS)
  async processAnalyticsQueue() {
    // Disabled - transcription is now handled by callinsights API
    // This method is kept for backward compatibility but does nothing
    return;

    if (this.isProcessing) {
      return; // Skip if already processing
    }

    try {
      this.isProcessing = true;

      // Calculate how many workers we can start
      const availableWorkers = this.MAX_CONCURRENT_WORKERS - this.activeWorkers;

      if (availableWorkers <= 0) {
        console.log(
          `⏸️  All ${this.MAX_CONCURRENT_WORKERS} workers are busy, waiting...`
        );
        return;
      }

      // Find pending calls (up to available workers)
      const calls = await this.callModel
        .find({
          "analytics.status": "pending",
        })
        .populate("contact", "name phone")
        .sort({ "analytics.queuedAt": 1 }) // Oldest first
        .limit(availableWorkers);

      if (calls.length === 0) {
        // No pending calls
        return;
      }

      console.log(
        `🚀 Starting ${calls.length} workers (${this.activeWorkers} already active, ${availableWorkers} available)`
      );

      // Process all calls concurrently
      const processPromises = calls.map((call) => this.processCall(call));

      // Fire all workers at once without waiting
      Promise.all(processPromises)
        .then(() => {
          console.log(`✅ Batch of ${calls.length} calls completed`);
        })
        .catch((error) => {
          console.error("Error in batch processing:", error);
        });
    } catch (error) {
      console.error("Error processing analytics queue:", error);
    } finally {
      this.isProcessing = false;
    }
  }

  // Process a single call in a worker thread
  private async processCall(call: CallDocument): Promise<void> {
    this.activeWorkers++;

    try {
      console.log(
        `🔄 Worker ${this.activeWorkers}/${this.MAX_CONCURRENT_WORKERS}: Processing call ${call._id}...`
      );

      // Mark as processing
      call.analytics = {
        ...call.analytics,
        status: "processing",
      };
      await call.save();

      try {
        // NOTE: Transcription is now handled by callinsights API
        // This method should only analyze calls that already have transcription from callinsights
        // If call has transcription from callinsights, analyze it
        // Otherwise, skip (transcription will be handled by callinsights API)

        // Check if call has transcription from callinsights
        const hasCallinsightsTranscription =
          call.templateProcessing?.transcription;

        if (!hasCallinsightsTranscription) {
          console.log(
            `⏭️  Call ${call._id} does not have callinsights transcription yet. Skipping analysis.`
          );
          // Reset status to pending so it can be processed later
          call.analytics = {
            ...call.analytics,
            status: "pending",
          };
          await call.save();
          return;
        }

        // Step 1: Get transcript from callinsights transcription
        // Step 2: Analyze the call with ChatGPT
        const analytics =
          await this.analyzeCallWithCallinsightsTranscription(call);

        // Update call with analytics
        call.analytics = {
          ...call.analytics,
          ...analytics,
          status: "completed",
          analyzedAt: new Date(),
        };

        await call.save();
        console.log(
          `✅ Worker completed: Call ${call._id} - Score: ${analytics.satisfactionScore}%`
        );
      } catch (error) {
        console.error(`❌ Worker error: Call ${call._id}:`, error.message);

        // Mark as failed
        call.analytics = {
          ...call.analytics,
          status: "failed",
          error: error.message,
        };
        await call.save();
      }
    } catch (error) {
      console.error(`❌ Worker error processing call ${call._id}:`, error);
    } finally {
      this.activeWorkers--;
      console.log(
        `📊 Worker finished. Active workers: ${this.activeWorkers}/${this.MAX_CONCURRENT_WORKERS}`
      );
    }
  }

  async getQueueStatus() {
    const pending = await this.callModel.countDocuments({
      "analytics.status": "pending",
    });
    const processing = await this.callModel.countDocuments({
      "analytics.status": "processing",
    });
    const completed = await this.callModel.countDocuments({
      "analytics.status": "completed",
    });
    const failed = await this.callModel.countDocuments({
      "analytics.status": "failed",
    });

    return {
      pending,
      processing,
      completed,
      failed,
      isProcessing: this.isProcessing,
      activeWorkers: this.activeWorkers,
      maxWorkers: this.MAX_CONCURRENT_WORKERS,
    };
  }

  /**
   * Analyze call using transcription from callinsights API
   */
  private async analyzeCallWithCallinsightsTranscription(
    call: CallDocument
  ): Promise<any> {
    this.logger.log(
      `Starting analysis for call ${call._id} using callinsights transcription`
    );

    let transcriptWithTimestamps = "";

    // Step 1: Get transcript from callinsights transcription
    const callinsightsTranscription = call.templateProcessing?.transcription;

    if (!callinsightsTranscription) {
      throw new Error("No callinsights transcription available");
    }

    try {
      // Extract transcript text from callinsights transcription
      // callinsights transcription is an array of objects with model and transcript
      if (Array.isArray(callinsightsTranscription)) {
        // Find merged transcript or use the first available
        const mergedTranscript =
          callinsightsTranscription.find(
            (t: any) => t.model === "Merged Transcript"
          ) || callinsightsTranscription[0];

        if (mergedTranscript && mergedTranscript.transcript) {
          // If transcript is a string, use it directly
          if (typeof mergedTranscript.transcript === "string") {
            transcriptWithTimestamps = mergedTranscript.transcript;
          } else if (typeof mergedTranscript.transcript === "object") {
            // If it's an object/array, convert to string
            transcriptWithTimestamps = JSON.stringify(
              mergedTranscript.transcript
            );
          }
        }
      } else if (typeof callinsightsTranscription === "string") {
        transcriptWithTimestamps = callinsightsTranscription;
      }

      if (!transcriptWithTimestamps) {
        throw new Error(
          "Could not extract transcript from callinsights transcription"
        );
      }

      this.logger.log(`Step 1 completed: Got transcript from callinsights`);
    } catch (error) {
      this.logger.error(
        `Failed to get transcript from callinsights: ${error.message}`,
        error.stack
      );
      throw error;
    }

    // Step 2: Analyze with ChatGPT
    try {
      this.logger.log(`Step 2: Analyzing with ChatGPT`);

      const contactInfo = {
        name: (call.contact as any)?.name,
        phone: (call.contact as any)?.phone,
      };

      const analysis = await this.chatGPTAnalysisService.analyzeCall(
        transcriptWithTimestamps,
        call.duration || 0,
        contactInfo
      );

      this.logger.log(`Step 2 completed: Analysis successful`);

      return {
        satisfactionScore: analysis.satisfactionScore,
        sentiment: analysis.sentiment,
        summary: analysis.summary,
        keyPoints: analysis.keyPoints,
        issues: analysis.issues,
        recommendations: analysis.recommendations,
        aiResponse: analysis.rawResponse,
      };
    } catch (error) {
      this.logger.error(
        `ChatGPT analysis failed: ${error.message}`,
        error.stack
      );
      throw new Error(`Failed to analyze call: ${error.message}`);
    }
  }

  /**
   * Build fallback transcript from existing conversation or transcript data
   */
  private buildFallbackTranscript(call: CallDocument): string {
    if (call.conversation && call.conversation.length > 0) {
      return call.conversation
        .map((msg) => {
          const timestamp = msg.timestamp
            ? `[${this.formatTimestamp(msg.timestamp)}]`
            : "";
          const speaker = msg.speaker === "agent" ? "Agent" : "Customer";
          return `${timestamp} ${speaker}: ${msg.message}`;
        })
        .join("\n");
    } else if (call.transcript && call.transcript.length > 0) {
      return call.transcript.join("\n");
    } else {
      return "No conversation transcript available";
    }
  }

  /**
   * Format Date to MM:SS timestamp
   */
  private formatTimestamp(date: Date): string {
    const totalSeconds = Math.floor(date.getTime() / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }

  async getAnalyticsReport(
    brandId: string,
    startDate?: string,
    endDate?: string,
    minScore?: number,
    maxScore?: number
  ) {
    const filter: any = {
      brand: new Types.ObjectId(brandId),
      "analytics.satisfactionScore": { $exists: true },
    };

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    if (minScore !== undefined || maxScore !== undefined) {
      filter["analytics.satisfactionScore"] = {};
      if (minScore !== undefined)
        filter["analytics.satisfactionScore"].$gte = minScore;
      if (maxScore !== undefined)
        filter["analytics.satisfactionScore"].$lte = maxScore;
    }

    const calls = await this.callModel
      .find(filter)
      .populate("contact", "name phone email")
      .populate("agent", "name email")
      .sort({ "analytics.satisfactionScore": -1 });

    // Calculate aggregate statistics
    const totalCalls = calls.length;
    const avgScore =
      totalCalls > 0
        ? calls.reduce(
            (sum, call) => sum + (call.analytics?.satisfactionScore || 0),
            0
          ) / totalCalls
        : 0;

    const sentimentCounts = calls.reduce(
      (acc, call) => {
        const sentiment = call.analytics?.sentiment || "neutral";
        acc[sentiment] = (acc[sentiment] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    return {
      totalCalls,
      averageScore: Math.round(avgScore * 10) / 10,
      sentimentDistribution: sentimentCounts,
      calls: calls.map((call) => ({
        _id: call._id,
        contact: call.contact,
        agent: call.agent,
        duration: call.duration,
        createdAt: (call as any).createdAt,
        analytics: call.analytics,
        room: call.room, // Include for audio playback
      })),
    };
  }

  // Legacy method - kept for compatibility
  async analyzeCalls(
    brandId: string,
    startDate: string,
    endDate: string,
    minDuration: number = 60
  ) {
    return this.queueCallsForAnalysis(brandId, startDate, endDate, minDuration);
  }

  async debugCalls(brandId: string) {
    const allCalls = await this.callModel
      .find({ brand: new Types.ObjectId(brandId) })
      .limit(20);

    return {
      totalCalls: await this.callModel.countDocuments({
        brand: new Types.ObjectId(brandId),
      }),
      completedCalls: await this.callModel.countDocuments({
        brand: new Types.ObjectId(brandId),
        status: "completed",
      }),
      callsWithDuration: await this.callModel.countDocuments({
        brand: new Types.ObjectId(brandId),
        duration: { $gte: 60 },
      }),
      sample: allCalls.map((call) => ({
        _id: call._id,
        status: call.status,
        duration: call.duration,
        createdAt: (call as any).createdAt,
        hasAnalytics: !!call.analytics,
        analyticsStatus: call.analytics?.status,
      })),
    };
  }
}
