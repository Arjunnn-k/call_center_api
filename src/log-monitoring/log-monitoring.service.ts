import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { Call, CallDocument } from '../entities/call.entity';
import {
  CallStatusLog,
  CallStatusLogDocument,
} from '../entities/call-status-log.entity';

interface LogEvent {
  timestamp: Date;
  level: string;
  message: string;
  roomName?: string;
  participantId?: string;
  callId?: string;
}

interface CallTrackingData {
  callId: string;
  roomName: string;
  phoneNumber: string;
  status:
    | 'starting'
    | 'failed'
    | 'completed'
    | 'participant_joined'
    | 'in_progress'
    | 'participant_disconnected'
    | 'audio_connected';
  startTime?: Date;
  endTime?: Date;
  logs: LogEvent[];
}

@Injectable()
export class LogMonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LogMonitoringService.name);
  private logProcess: ChildProcess | null = null;
  private activeCalls: Map<string, CallTrackingData> = new Map();
  private isMonitoring = false;

  constructor(
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    @InjectModel(CallStatusLog.name)
    private callStatusLogModel: Model<CallStatusLogDocument>,
  ) {}

  async onModuleInit() {
    await this.startLogMonitoring();
  }

  async onModuleDestroy() {
    await this.stopLogMonitoring();
  }

  /**
   * Start monitoring LiveKit agent logs
   */
  async startLogMonitoring(): Promise<void> {
    if (this.isMonitoring) {
      this.logger.warn('Log monitoring is already running');
      return;
    }

    try {
      const callerDir = path.join(process.cwd(), '../../../caller');
      this.logger.log(`Starting log monitoring from directory: ${callerDir}`);

      // Start monitoring agent logs - using docker logs if containerized, or direct log files
      this.logProcess = spawn('python3', ['agent.py', 'dev'], {
        cwd: callerDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1', // Ensure real-time log output
        },
      });

      if (this.logProcess.stdout) {
        this.logProcess.stdout.on('data', (data: Buffer) => {
          this.processLogData(data.toString(), 'stdout');
        });
      }

      if (this.logProcess.stderr) {
        this.logProcess.stderr.on('data', (data: Buffer) => {
          this.processLogData(data.toString(), 'stderr');
        });
      }

      this.logProcess.on('exit', (code) => {
        this.logger.warn(`Log monitoring process exited with code: ${code}`);
        this.isMonitoring = false;

        // Auto-restart after delay if not intentionally stopped
        if (code !== 0) {
          setTimeout(() => {
            this.startLogMonitoring();
          }, 5000);
        }
      });

      this.logProcess.on('error', (error) => {
        this.logger.error(`Log monitoring process error: ${error.message}`);
        this.isMonitoring = false;
      });

      this.isMonitoring = true;
      this.logger.log('✅ Log monitoring started successfully');
    } catch (error) {
      this.logger.error(`Failed to start log monitoring: ${error.message}`);
      throw error;
    }
  }

  /**
   * Stop monitoring logs
   */
  async stopLogMonitoring(): Promise<void> {
    if (this.logProcess) {
      this.logProcess.kill('SIGTERM');
      this.logProcess = null;
    }
    this.isMonitoring = false;
    this.logger.log('🛑 Log monitoring stopped');
  }

  /**
   * Process incoming log data from the agent
   */
  private processLogData(data: string, source: 'stdout' | 'stderr'): void {
    const lines = data.split('\n').filter((line) => line.trim());

    for (const line of lines) {
      try {
        const logEvent = this.parseLogLine(line, source);
        if (logEvent) {
          this.handleLogEvent(logEvent);
        }
      } catch (error) {
        // Ignore parsing errors for malformed log lines
      }
    }
  }

  /**
   * Parse a single log line into a structured LogEvent
   */
  private parseLogLine(
    line: string,
    source: 'stdout' | 'stderr',
  ): LogEvent | null {
    // Try to parse structured logs first (JSON format)
    try {
      const parsed = JSON.parse(line);
      return {
        timestamp: new Date(parsed.timestamp || Date.now()),
        level: parsed.level || (source === 'stderr' ? 'ERROR' : 'INFO'),
        message: parsed.message || line,
        roomName: parsed.room_name,
        participantId: parsed.participant_id,
        callId: parsed.call_id,
      };
    } catch {
      // Fall back to plain text parsing
    }

    // Parse plain text logs with common patterns
    const patterns = [
      // Pattern: "Starting agent job for room room_123456"
      /Starting agent job for room (\w+)/,
      // Pattern: "Participant +1234567890 joined the room"
      /Participant ([\+\d\s\-\(\)]+) joined the room/,
      // Pattern: "Call ended. Room room_123456 deleted successfully"
      /Call ended\. Room (\w+) deleted successfully/,
      // Pattern: "Error creating SIP participant"
      /Error creating SIP participant/,
      // Pattern: "Session ended. Duration: 45.2s"
      /Session ended\. Duration: ([\d\.]+)s/,
    ];

    let roomName: string | undefined;
    let participantId: string | undefined;

    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match) {
        if (pattern.source.includes('room')) {
          roomName = match[1];
        }
        if (pattern.source.includes('Participant')) {
          participantId = match[1];
        }
        break;
      }
    }

    return {
      timestamp: new Date(),
      level: source === 'stderr' ? 'ERROR' : 'INFO',
      message: line.trim(),
      roomName,
      participantId,
    };
  }

  /**
   * Handle parsed log events and update call tracking
   */
  private async handleLogEvent(event: LogEvent): Promise<void> {
    try {
      // Extract call tracking info from the event
      const roomName =
        event.roomName || this.extractRoomFromMessage(event.message);
      const phoneNumber =
        event.participantId || this.extractPhoneFromMessage(event.message);

      if (roomName || phoneNumber) {
        await this.updateCallTracking(event, roomName, phoneNumber);
      }

      // Log significant events
      if (this.isSignificantEvent(event)) {
        this.logger.log(`📞 Call Event: ${event.message}`);
      }
    } catch (error) {
      this.logger.error(`Error handling log event: ${error.message}`);
    }
  }

  /**
   * Extract room name from log message using patterns
   */
  private extractRoomFromMessage(message: string): string | undefined {
    const roomPatterns = [/room (\w+)/i, /Room (\w+)/];

    for (const pattern of roomPatterns) {
      const match = message.match(pattern);
      if (match) return match[1];
    }

    return undefined;
  }

  /**
   * Extract phone number from log message
   */
  private extractPhoneFromMessage(message: string): string | undefined {
    const phonePatterns = [
      /Participant ([\+\d\s\-\(\)]+)/,
      /phone_number["']?\s*:\s*["']?([\+\d\s\-\(\)]+)/,
    ];

    for (const pattern of phonePatterns) {
      const match = message.match(pattern);
      if (match) return match[1].trim();
    }

    return undefined;
  }

  /**
   * Update call tracking data and database
   */
  private async updateCallTracking(
    event: LogEvent,
    roomName?: string,
    phoneNumber?: string,
  ): Promise<void> {
    let trackingKey = roomName;
    if (!trackingKey && phoneNumber) {
      // Try to find existing tracking by phone number
      for (const [key, data] of this.activeCalls.entries()) {
        if (data.phoneNumber === phoneNumber) {
          trackingKey = key;
          break;
        }
      }
    }

    if (!trackingKey) return;

    // Get or create tracking data
    let trackingData = this.activeCalls.get(trackingKey);
    if (!trackingData && roomName) {
      // Try to find the database call record by room name or phone
      let dbCall: CallDocument | null = null;

      if (phoneNumber) {
        // Find call by phone number that's currently in progress
        dbCall = await this.callModel
          .findOne({
            $or: [
              { status: 'in_progress' },
              { status: 'scheduled', startedAt: { $exists: true } },
            ],
          })
          .populate('contact', 'phone');

        // Check if the phone matches
        if (dbCall && (dbCall.contact as any)?.phone === phoneNumber) {
          // Found matching call
        } else {
          dbCall = null;
        }
      }

      if (dbCall) {
        trackingData = {
          callId: (dbCall._id as any).toString(),
          roomName: roomName,
          phoneNumber: phoneNumber || (dbCall.contact as any)?.phone || '',
          status: 'starting',
          logs: [],
        };
        this.activeCalls.set(trackingKey, trackingData);
      }
    }

    if (!trackingData) return;

    // Add log to tracking data
    trackingData.logs.push(event);

    // Update status based on log message
    const newStatus = this.determineCallStatus(event);
    if (newStatus && newStatus !== trackingData.status) {
      trackingData.status = newStatus;

      if (newStatus === 'in_progress' && !trackingData.startTime) {
        trackingData.startTime = event.timestamp;
      }
      if (
        (newStatus === 'completed' || newStatus === 'failed') &&
        !trackingData.endTime
      ) {
        trackingData.endTime = event.timestamp;
      }

      // Store status log with exact status
      await this.storeStatusLog(
        trackingData.callId,
        newStatus,
        event.timestamp,
        {
          roomName: trackingData.roomName,
          phoneNumber: trackingData.phoneNumber,
          source: 'system',
        },
      );

      // Update database
      await this.updateCallInDatabase(trackingData, newStatus);
    }

    // Clean up completed calls after some time
    if (
      trackingData.status === 'completed' ||
      trackingData.status === 'failed'
    ) {
      setTimeout(() => {
        this.activeCalls.delete(trackingKey!);
      }, 60000); // Keep for 1 minute after completion
    }
  }

  /**
   * Determine call status from log event
   */
  private determineCallStatus(
    event: LogEvent,
  ): CallTrackingData['status'] | null {
    const message = event.message.toLowerCase();

    if (
      message.includes('starting agent job') ||
      message.includes('agent created')
    ) {
      return 'starting';
    }
    if (message.includes('participant') && message.includes('joined')) {
      return 'participant_joined';
    }
    if (message.includes('session') && message.includes('start')) {
      return 'in_progress';
    }
    if (message.includes('call ended') || message.includes('session ended')) {
      return 'completed';
    }
    if (message.includes('error') || message.includes('failed')) {
      return 'failed';
    }

    return null;
  }

  /**
   * Update call status in database
   */
  private async updateCallInDatabase(
    trackingData: CallTrackingData,
    status: CallTrackingData['status'],
  ): Promise<void> {
    try {
      const updateData: any = {};

      switch (status) {
        case 'in_progress':
          updateData.status = 'in_progress';
          if (trackingData.startTime) {
            updateData.startedAt = trackingData.startTime;
          }
          break;

        case 'completed':
          updateData.status = 'completed';
          updateData.completedAt = trackingData.endTime || new Date();
          if (trackingData.startTime && trackingData.endTime) {
            const duration = Math.round(
              (trackingData.endTime.getTime() -
                trackingData.startTime.getTime()) /
                1000,
            );
            updateData.duration = duration;
          }
          break;

        case 'failed':
          updateData.status = 'failed';
          updateData.completedAt = trackingData.endTime || new Date();

          // Extract error information from logs
          const errorLogs = trackingData.logs.filter(
            (log) =>
              log.level === 'ERROR' ||
              log.message.toLowerCase().includes('error'),
          );
          if (errorLogs.length > 0) {
            const latestError = errorLogs[errorLogs.length - 1];
            updateData.notes = `Failed: ${latestError.message}`;
          }
          break;

        case 'participant_joined':
          updateData.status = 'participant_joined';
          break;

        case 'in_progress':
          updateData.status = 'in_progress';
          break;

        case 'participant_disconnected':
          updateData.status = 'participant_disconnected';
          break;

        case 'audio_connected':
          updateData.status = 'audio_connected';
          break;

        case 'starting':
          updateData.status = 'starting';
          break;

        case 'failed':
          updateData.status = 'failed';
          break;

        case 'completed':
          updateData.status = 'completed';
          break;
      }

      const updatedCall = await this.callModel.findByIdAndUpdate(
        trackingData.callId,
        updateData,
        { new: true },
      );

      if (updatedCall) {
        this.logger.log(
          `📞 Call ${trackingData.callId} status updated to: ${status}`,
        );
      } else {
        this.logger.warn(`Call ${trackingData.callId} not found in database`);
      }
    } catch (error) {
      this.logger.error(
        `Failed to update call ${trackingData.callId}: ${error.message}`,
      );
    }
  }

  /**
   * Check if this is a significant event worth logging
   */
  private isSignificantEvent(event: LogEvent): boolean {
    const message = event.message.toLowerCase();
    const significantKeywords = [
      'starting agent job',
      'participant joined',
      'call ended',
      'session ended',
      'error',
      'failed',
      'room deleted',
    ];

    return significantKeywords.some((keyword) => message.includes(keyword));
  }

  /**
   * Get current tracking status for all active calls
   */
  getActiveCallsStatus(): { [key: string]: CallTrackingData } {
    const result: { [key: string]: CallTrackingData } = {};
    for (const [key, data] of this.activeCalls.entries()) {
      result[key] = {
        ...data,
        logs: data.logs.slice(-10), // Only include last 10 logs to avoid too much data
      };
    }
    return result;
  }

  /**
   * Get tracking data for a specific call
   */
  getCallTrackingData(callId: string): CallTrackingData | null {
    for (const data of this.activeCalls.values()) {
      if (data.callId === callId) {
        return data;
      }
    }
    return null;
  }

  /**
   * Register a new call for tracking (called when dispatch starts)
   */
  registerCallForTracking(
    callId: string,
    phoneNumber: string,
    roomName?: string,
  ): void {
    const trackingKey = roomName || phoneNumber;
    const trackingData: CallTrackingData = {
      callId,
      roomName: roomName || '',
      phoneNumber,
      status: 'starting',
      logs: [],
    };

    this.activeCalls.set(trackingKey, trackingData);
    this.logger.log(
      `📞 Registered call ${callId} for tracking with phone: ${phoneNumber}`,
    );
  }

  /**
   * Store status log with exact status and timestamp
   */
  private async storeStatusLog(
    callId: string,
    status: string,
    timestamp: Date,
    metadata: {
      roomName?: string;
      phoneNumber?: string;
      source: string;
    },
  ): Promise<void> {
    try {
      const statusLog = new this.callStatusLogModel({
        call: callId,
        status,
        timestamp,
        roomName: metadata.roomName,
        phoneNumber: metadata.phoneNumber,
        source: metadata.source,
      });

      await statusLog.save();
      this.logger.debug(
        `📝 Stored status log: ${status} for call ${callId} at ${timestamp}`,
      );
    } catch (error) {
      this.logger.error(`Error storing status log: ${error.message}`);
    }
  }
}
