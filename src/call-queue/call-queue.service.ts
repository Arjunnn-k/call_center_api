import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Cron, CronExpression } from "@nestjs/schedule";
import { exec } from "child_process";
import { promisify } from "util";
import { Call, CallDocument } from "../entities/call.entity";
import { Contact, ContactDocument } from "../entities/contact.entity";
import { LogMonitoringService } from "../log-monitoring/log-monitoring.service";

const execAsync = promisify(exec);

@Injectable()
export class CallQueueService {
  private readonly logger = new Logger(CallQueueService.name);
  private isProcessingCall = false; // Lock to prevent concurrent call processing

  constructor(
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    @InjectModel(Contact.name) private contactModel: Model<ContactDocument>,
    private logMonitoringService: LogMonitoringService
  ) {}

  // Run every 10 seconds to check for scheduled calls
  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledCalls() {
    // Check if a call is already being processed
    if (this.isProcessingCall) {
      this.logger.debug(
        "⏳ A call is already being processed, skipping queue processing..."
      );
      return;
    }

    // Check if there are any active calls in the database
    const hasActiveCalls = await this.hasActiveCallsInProgress();
    if (hasActiveCalls) {
      this.logger.debug(
        "⏳ Active call detected, skipping queue processing..."
      );
      return;
    }

    try {
      const now = new Date();
      const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
      const oneMinuteFromNow = new Date(now.getTime() + 60 * 1000);

      // Find calls scheduled for the current time window (±1 minute)
      const scheduledCalls = await this.callModel
        .find({
          status: "scheduled",
        })
        .sort({ createdAt: 1 }) // Sort by createdAt ascending
        .populate("contact", "name phone vehicle email")
        .populate("agent", "name email")
        .populate("brand", "name");
      // Sort the scheduled calls by createdAt ascending
      // Sorting is now handled in the query above with .sort({ createdAt: 1 })

      this.logger.log(`Found ${scheduledCalls.length} calls to process`);

      // Process only the first call if any are found
      if (scheduledCalls.length > 0) {
        const callToProcess = scheduledCalls[0];
        this.logger.log(
          `🚀 Processing call for ${(callToProcess.contact as any).name} - ${(callToProcess.contact as any).phone}`
        );
        await this.processCall(callToProcess);

        // Log remaining calls that will be processed later
        if (scheduledCalls.length > 1) {
          this.logger.log(
            `⏳ ${scheduledCalls.length - 1} calls remaining in queue, will be processed after current call completes`
          );
        }
      }
    } catch (error) {
      this.logger.error("❌ Error processing scheduled calls:", error);
    }
  }

  private async processCall(call: CallDocument) {
    // Set processing lock to prevent concurrent calls
    this.isProcessingCall = true;
    this.logger.log(`🔒 Processing lock acquired for call ${call._id}`);

    try {
      // Check if required data exists
      if (
        !call.contact ||
        !(call.contact as any).name ||
        !(call.contact as any).phone
      ) {
        this.logger.error(
          `❌ Call ${call._id} has invalid or missing contact data`
        );

        // Mark call as failed due to invalid contact
        await this.callModel.findByIdAndUpdate(call._id, {
          status: "failed",
          completedAt: new Date(),
          notes: "Failed: Contact data not found or invalid",
        });
        return;
      }

      // Agent is optional for calls, so we'll use a default if not provided
      let agentName = "AI Caller System";
      if (call.agent && (call.agent as any).name) {
        agentName = (call.agent as any).name;
      }

      if (!call.brand || !(call.brand as any).name) {
        this.logger.error(
          `❌ Call ${call._id} has invalid or missing brand data`
        );

        // Mark call as failed due to invalid brand
        await this.callModel.findByIdAndUpdate(call._id, {
          status: "failed",
          completedAt: new Date(),
          notes: "Failed: Brand data not found or invalid",
        });
        return;
      }

      this.logger.log(
        `🚀 Processing call for ${(call.contact as any).name} - ${(call.contact as any).phone}`
      );

      // Update call status to in_progress
      await this.callModel.findByIdAndUpdate(call._id, {
        status: "in_progress",
        startedAt: new Date(),
      });

      // Prepare metadata for LiveKit dispatch
      const metadata = {
        phone_number: (call.contact as any).phone,
        conversation_id: call.conversationId ?? 0,
        dial_info: {
          name: (call.contact as any).name,
          gender: this.determineGender((call.contact as any).name),
        },
        vehicle_info: {
          model: (call.contact as any).vehicle?.name || "Not specified",
          price: (call.contact as any).vehicle?.price || "Not specified",
        },
        city_name: (call.brand as any)?.city || "Gurgaon", // Add city from brand or default
      };

      // Register call for tracking before dispatching
      this.logMonitoringService.registerCallForTracking(
        (call._id as any).toString(),
        (call.contact as any).phone
      );

      // Execute LiveKit dispatch command
      const dispatchResult = await this.executeLiveKitDispatch(metadata);

      // Update call with room name if available
      if (dispatchResult.roomName) {
        await this.callModel.findByIdAndUpdate(call._id, {
          room: dispatchResult.roomName,
        });
        this.logger.log(
          `📝 Updated call ${call._id} with room: ${dispatchResult.roomName}`
        );
      }

      this.logger.log(
        `✅ Successfully dispatched call for ${(call.contact as any).name}`
      );
    } catch (error) {
      this.logger.error(`❌ Error processing call ${call._id}:`, error);

      // Update call status to failed
      await this.callModel.findByIdAndUpdate(call._id, {
        status: "failed",
        completedAt: new Date(),
        notes: `Failed to dispatch: ${error.message}`,
      });
    } finally {
      // Always release the processing lock
      this.isProcessingCall = false;
      this.logger.log(`🔓 Processing lock released for call ${call._id}`);
    }
  }

  private async executeLiveKitDispatch(
    metadata: any
  ): Promise<{ success: boolean; output: string; roomName?: string }> {
    // Build Node.js script command with arguments
    const scriptPath = "scripts/dispatchAgentCall.js";
    const phoneNumber = metadata.phone_number.replace("+91", "1124"); // Remove +91 prefix if present
    const name = metadata.dial_info?.name || "Customer";
    const gender = metadata.dial_info?.gender || "male";
    const model = metadata.vehicle_info?.model || "Not specified";
    const price = metadata.vehicle_info?.price || "Not specified";
    const cityName = metadata.city_name || "Gurgaon";
    const conversationId = metadata.conversation_id ?? 0;

    const command = `node ${scriptPath} --phone "${phoneNumber}" --name "${name}" --gender "${gender}" --model "${model}" --price "${price}" --city "${cityName}" --conversation-id ${conversationId}`;

    this.logger.log(`🔧 Executing Node.js dispatch: ${command}`);

    try {
      const { stdout, stderr } = await execAsync(command);

      if (stderr) {
        this.logger.warn(`⚠️ Node.js dispatch stderr: ${stderr}`);
      }

      if (stdout) {
        this.logger.log(`📋 Node.js dispatch stdout: ${stdout}`);

        // Extract room name from output (format: "Room: call-<phone>")
        const roomMatch = stdout.match(/Room:\s*([^\s\n]+)/i);
        if (roomMatch) {
          let roomName = roomMatch[1].trim();

          // Clean room name: remove escaped quotes and surrounding quotes
          roomName = roomName.replace(/\\"/g, "").replace(/\\'/g, "");
          while (
            (roomName.startsWith('"') && roomName.endsWith('"')) ||
            (roomName.startsWith("'") && roomName.endsWith("'"))
          ) {
            roomName = roomName.slice(1, -1);
          }

          this.logger.log(`🏠 Extracted and cleaned room name: ${roomName}`);
          return { success: true, output: stdout, roomName };
        }
      }

      return { success: true, output: stdout };
    } catch (error) {
      this.logger.error(`❌ Node.js dispatch failed: ${error.message}`);
      throw error;
    }
  }

  private determineGender(name: string): string {
    // Simple gender determination based on common names
    const femaleNames = [
      "sarah",
      "lisa",
      "emma",
      "anna",
      "jennifer",
      "maria",
      "priya",
      "anita",
      "kavya",
      "pooja",
      "sneha",
      "riya",
      "divya",
    ];

    const nameToCheck = name.toLowerCase().trim();
    return femaleNames.some((femaleName) => nameToCheck.includes(femaleName))
      ? "female"
      : "male";
  }

  // Manual method to trigger queue processing (for testing)
  async processQueueManually(): Promise<{
    processed: number;
    message: string;
  }> {
    // Check if a call is already being processed
    if (this.isProcessingCall) {
      this.logger.log(
        "⏳ A call is already in progress, manual processing skipped"
      );
      return {
        processed: 0,
        message: "A call is already in progress, manual processing skipped",
      };
    }

    // Check if there are any active calls in the system
    const hasActiveCalls = await this.hasActiveCallsInProgress();
    if (hasActiveCalls) {
      this.logger.log("⏳ Active call detected, manual processing skipped");
      return {
        processed: 0,
        message:
          "Active call detected (starting/participant_joined/audio_connected/in_progress), manual processing skipped",
      };
    }

    this.logger.log("🔄 Manual queue processing triggered");

    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);

    const scheduledCalls = await this.callModel
      .find({
        status: "scheduled",
        scheduledAt: {
          $gte: fiveMinutesAgo,
          $lte: fiveMinutesFromNow,
        },
      })
      .populate("contact", "name phone vehicle email")
      .populate("agent", "name email")
      .populate("brand", "name");

    // Process only the first call if any are found
    if (scheduledCalls.length > 0) {
      this.logger.log(
        `🚀 Manual processing: Found ${scheduledCalls.length} calls, processing the first one`
      );
      await this.processCall(scheduledCalls[0]);

      return {
        processed: 1,
        message: `Processed 1 call (${scheduledCalls.length - 1} remaining in queue)`,
      };
    }

    return {
      processed: 0,
      message: "No scheduled calls found to process",
    };
  }

  // Get queue status
  async getQueueStatus(): Promise<any> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

    const [scheduled, inProgress, completed, failed] = await Promise.all([
      this.callModel.countDocuments({
        status: "scheduled",
        scheduledAt: { $gte: now, $lte: oneHourFromNow },
      }),
      this.callModel.countDocuments({ status: "in_progress" }),
      this.callModel.countDocuments({
        status: "completed",
        completedAt: { $gte: oneHourAgo },
      }),
      this.callModel.countDocuments({
        status: "failed",
        completedAt: { $gte: oneHourAgo },
      }),
    ]);

    const upcomingCalls = await this.callModel
      .find({
        status: "scheduled",
        scheduledAt: { $gte: now, $lte: oneHourFromNow },
      })
      .populate("contact", "name phone")
      .sort({ scheduledAt: 1 })
      .limit(10);

    return {
      stats: {
        scheduled,
        inProgress,
        completed,
        failed,
      },
      processing: {
        isProcessing: this.isProcessingCall,
        status: this.isProcessingCall
          ? "A call is currently being processed"
          : "Queue is ready to process calls",
      },
      upcomingCalls: upcomingCalls.map((call) => ({
        id: call._id,
        contactName: (call.contact as any).name,
        contactPhone: (call.contact as any).phone,
        scheduledAt: call.scheduledAt,
        timeUntilCall: call.scheduledAt
          ? Math.round((call.scheduledAt.getTime() - now.getTime()) / 1000 / 60)
          : 0,
      })),
    };
  }

  // Update call status (callback from LiveKit agent)
  async updateCallStatus(
    callId: string,
    status: "completed" | "failed",
    notes?: string,
    duration?: number
  ): Promise<CallDocument> {
    const updateData: any = {
      status,
      completedAt: new Date(),
    };

    if (notes) updateData.notes = notes;
    if (duration) updateData.duration = duration;

    const updatedCall = await this.callModel.findByIdAndUpdate(
      callId,
      updateData,
      { new: true }
    );

    if (!updatedCall) {
      throw new Error("Call not found");
    }

    this.logger.log(`📞 Call ${callId} status updated to: ${status}`);

    // After call completion, trigger processing of next scheduled calls
    if (status === "completed" || status === "failed") {
      this.logger.log("🔄 Call finished, checking for next scheduled calls...");
      setTimeout(() => {
        this.processNextScheduledCalls();
      }, 5000); // Wait 5 seconds before processing next calls
    }

    return updatedCall;
  }

  // Process next available scheduled calls
  private async processNextScheduledCalls() {
    // Check if a call is already being processed
    if (this.isProcessingCall) {
      this.logger.log(
        "⏳ A call is already in progress, skipping next scheduled calls processing..."
      );
      return;
    }

    // Check if there are any active calls in the system
    const hasActiveCalls = await this.hasActiveCallsInProgress();
    if (hasActiveCalls) {
      this.logger.log(
        "⏳ Active call detected, skipping next scheduled calls processing..."
      );
      return;
    }

    try {
      const now = new Date();
      const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);

      // Find next scheduled calls that are due or will be due soon
      const nextCalls = await this.callModel
        .find({
          status: "scheduled",
          scheduledAt: { $lte: tenMinutesFromNow },
        })
        .populate("contact", "name phone vehicle email")
        .populate("agent", "name email")
        .populate("brand", "name")
        .sort({ scheduledAt: 1 })
        .limit(1); // Process only one call at a time

      if (nextCalls.length > 0) {
        this.logger.log(
          `🚀 Processing next scheduled call for ${(nextCalls[0].contact as any).name}`
        );

        // Process only the first call
        await this.processCall(nextCalls[0]);

        // Log remaining calls that will be processed later
        if (nextCalls.length > 1) {
          this.logger.log(
            `⏳ ${nextCalls.length - 1} calls remaining in queue, will be processed after current call completes`
          );
        }
      } else {
        this.logger.log("📭 No more scheduled calls to process at this time");
      }
    } catch (error) {
      this.logger.error("❌ Error processing next scheduled calls:", error);
    }
  }

  // Check for overdue calls and process them
  @Cron("0 */5 * * * *") // Every 5 minutes
  async processOverdueCalls() {
    // Check if a call is already being processed
    if (this.isProcessingCall) {
      this.logger.log(
        "⏳ A call is already in progress, skipping overdue calls processing..."
      );
      return;
    }

    // Check if there are any active calls in the system
    const hasActiveCalls = await this.hasActiveCallsInProgress();
    if (hasActiveCalls) {
      this.logger.log(
        "⏳ Active call detected, skipping overdue calls processing..."
      );
      return;
    }

    try {
      const now = new Date();
      const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

      // Find calls that are overdue (scheduled time has passed but still in 'scheduled' status)
      const overdueCalls = await this.callModel
        .find({
          status: "scheduled",
          scheduledAt: { $lt: fiveMinutesAgo },
        })
        .populate("contact", "name phone vehicle email")
        .populate("agent", "name email")
        .populate("brand", "name");

      if (overdueCalls.length > 0) {
        this.logger.warn(
          `⚠️ Found ${overdueCalls.length} overdue calls, processing the first one now...`
        );

        // Process only the first overdue call
        await this.processCall(overdueCalls[0]);

        // Log remaining overdue calls that will be processed later
        if (overdueCalls.length > 1) {
          this.logger.log(
            `⏳ ${overdueCalls.length - 1} overdue calls remaining, will be processed after current call completes`
          );
        }
      }
    } catch (error) {
      this.logger.error("❌ Error processing overdue calls:", error);
    }
  }

  // Get real-time call tracking data
  getCallTrackingData(callId: string): any {
    return this.logMonitoringService.getCallTrackingData(callId);
  }

  // Get all active calls with live tracking
  getActiveCallsWithTracking(): any {
    return this.logMonitoringService.getActiveCallsStatus();
  }

  // Get enhanced queue status with real-time tracking
  async getEnhancedQueueStatus(): Promise<any> {
    const basicStatus = await this.getQueueStatus();
    const activeCalls = this.logMonitoringService.getActiveCallsStatus();

    return {
      ...basicStatus,
      realTimeTracking: {
        activeCallsCount: Object.keys(activeCalls).length,
        activeCalls: Object.values(activeCalls).map((call) => ({
          callId: call.callId,
          phoneNumber: call.phoneNumber,
          status: call.status,
          duration: call.startTime
            ? Math.round((Date.now() - call.startTime.getTime()) / 1000)
            : 0,
          lastActivity:
            call.logs.length > 0
              ? call.logs[call.logs.length - 1].timestamp
              : null,
        })),
      },
    };
  }

  // Get detailed queue metrics
  async getDetailedQueueMetrics(): Promise<any> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

    const [
      totalScheduled,
      currentlyInProgress,
      completedToday,
      failedToday,
      overdueCalls,
      upcomingHour,
    ] = await Promise.all([
      this.callModel.countDocuments({ status: "scheduled" }),
      this.callModel.countDocuments({ status: "in_progress" }),
      this.callModel.countDocuments({
        status: "completed",
        completedAt: { $gte: oneDayAgo },
      }),
      this.callModel.countDocuments({
        status: "failed",
        completedAt: { $gte: oneDayAgo },
      }),
      this.callModel.countDocuments({
        status: "scheduled",
        scheduledAt: { $lt: now },
      }),
      this.callModel.countDocuments({
        status: "scheduled",
        scheduledAt: { $gte: now, $lte: oneHourFromNow },
      }),
    ]);

    // Get next 10 calls to be processed
    const nextCalls = await this.callModel
      .find({ status: "scheduled" })
      .populate("contact", "name phone")
      .sort({ scheduledAt: 1 })
      .limit(10);

    // Get currently running calls
    const activeCalls = await this.callModel
      .find({ status: "in_progress" })
      .populate("contact", "name phone")
      .sort({ startedAt: -1 });

    return {
      stats: {
        totalScheduled,
        currentlyInProgress,
        completedToday,
        failedToday,
        overdueCalls,
        upcomingHour,
      },
      nextCalls: nextCalls.map((call) => ({
        id: call._id,
        contactName: (call.contact as any).name,
        contactPhone: (call.contact as any).phone,
        scheduledAt: call.scheduledAt,
        timeUntilCall: call.scheduledAt
          ? Math.round((call.scheduledAt.getTime() - now.getTime()) / 1000 / 60)
          : 0,
        isOverdue: call.scheduledAt ? call.scheduledAt < now : false,
      })),
      activeCalls: activeCalls.map((call) => ({
        id: call._id,
        contactName: (call.contact as any).name,
        contactPhone: (call.contact as any).phone,
        startedAt: call.startedAt,
        duration: call.startedAt
          ? Math.round((now.getTime() - call.startedAt.getTime()) / 1000 / 60)
          : 0,
      })),
      queueHealth: {
        isHealthy: overdueCalls === 0 && currentlyInProgress < 10, // Assuming max 10 concurrent calls
        overdueCallsCount: overdueCalls,
        concurrentCallsCount: currentlyInProgress,
      },
    };
  }

  /**
   * Check if there are any active calls in progress
   * Simple check: only database status
   * Active statuses: starting, scheduled, participant_joined, audio_connected, in_progress, ringing, answered
   */
  private async hasActiveCallsInProgress(): Promise<boolean> {
    try {
      const activeCallCount = await this.callModel.countDocuments({
        status: {
          $in: [
            "starting",
            "participant_joined",
            "audio_connected",
            "in_progress",
            "ringing",
            "answered",
          ],
        },
      });

      if (activeCallCount > 0) {
        this.logger.log(
          `📊 Found ${activeCallCount} active call(s) in database`
        );
        return true;
      }

      return false;
    } catch (error) {
      this.logger.error(`❌ Error checking active calls: ${error.message}`);
      return true; // Assume active calls on error to be safe
    }
  }

  /**
   * Cron job to automatically mark long-running calls as completed
   * Runs every 5 minutes to check for calls that have been in_progress for more than 10 minutes
   */
  @Cron("0 */5 * * * *") // Every 5 minutes
  async markLongRunningCallsAsCompleted() {
    try {
      const now = new Date();
      const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000); // 10 minutes ago

      // Find calls that have been in_progress for more than 10 minutes
      const longRunningCalls = await this.callModel.find({
        status: "in_progress",
        startedAt: { $lt: tenMinutesAgo }, // started more than 10 minutes ago
      });

      if (longRunningCalls.length > 0) {
        this.logger.warn(
          `⚠️ Found ${longRunningCalls.length} call(s) that have been running for more than 10 minutes. Marking as completed...`
        );

        // Update all long-running calls to completed status
        const updateResult = await this.callModel.updateMany(
          {
            status: "in_progress",
            startedAt: { $lt: tenMinutesAgo },
          },
          {
            $set: {
              status: "completed",
              completedAt: now,
              notes:
                "Automatically marked as completed due to long running time (>10 minutes)",
            },
          }
        );

        this.logger.log(
          `✅ Successfully marked ${updateResult.modifiedCount} long-running call(s) as completed`
        );

        // Log details of each call that was marked as completed
        for (const call of longRunningCalls) {
          const duration = call.startedAt
            ? Math.round((now.getTime() - call.startedAt.getTime()) / 1000 / 60)
            : 0;

          this.logger.log(
            `📞 Call ${call._id} marked as completed (was running for ${duration} minutes)`
          );
        }
      } else {
        this.logger.debug(
          "✅ No long-running calls found to mark as completed"
        );
      }
    } catch (error) {
      this.logger.error(
        "❌ Error in markLongRunningCallsAsCompleted cron job:",
        error
      );
    }
  }
}
