import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Query,
  UseInterceptors,
  UploadedFile,
  ParseFilePipe,
  MaxFileSizeValidator,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { CallTrackingService } from './call-tracking.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TranscriptDto, TranscriptResponseDto, BatchTranscriptDto, BatchTranscriptResponseDto, LlmLogsDto } from './dto/transcript.dto';
import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsNumber,
  IsObject,
} from 'class-validator';

// Valid call statuses
export enum CallTrackingStatus {
  STARTING = 'starting',
  PARTICIPANT_JOINED = 'participant_joined',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTICIPANT_DISCONNECTED = 'participant_disconnected',
  AUDIO_CONNECTED = 'audio_connected',
}

// DTOs for request validation
export class CallStatusUpdateDto {
  @IsString()
  @IsNotEmpty()
  roomName: string;

  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @IsEnum(CallTrackingStatus)
  status: CallTrackingStatus;

  @IsString()
  @IsNotEmpty()
  timestamp: string;

  @IsOptional()
  @IsString()
  participantId?: string;

  @IsOptional()
  @IsNumber()
  duration?: number;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsObject()
  metadata?: any;

  @IsOptional()
  @IsString()
  s3Url?: string;
}

export class UpdateCallConversationDto {
  @IsString()
  @IsNotEmpty()
  roomName: string;

  @IsString()
  @IsNotEmpty()
  timestamp: string;

  @IsEnum(['agent', 'customer'])
  speaker: 'agent' | 'customer';

  @IsString()
  @IsNotEmpty()
  message: string;

  @IsOptional()
  @IsString()
  intent?: string;

  @IsOptional()
  @IsNumber()
  confidence?: number;

  @IsOptional()
  @IsObject()
  metadata?: any;
}

// Response interfaces
export interface LiveCallData {
  callId: string;
  roomName: string;
  phoneNumber: string;
  status: string;
  startTime?: Date;
  endTime?: Date;
  participantId?: string;
  duration?: number;
  lastUpdate: Date;
  conversationCount: number;
  latestConversation?: any;
  responseApiTools?: any[];
  analytics?: any;
  templateProcessing?: any;
}

export interface ConversationEntry {
  id: string;
  callId: string;
  roomName: string;
  timestamp: Date;
  speaker: 'agent' | 'customer';
  message: string;
  intent?: string;
  confidence?: number;
  metadata?: any;
}

@Controller('call-tracking')
export class CallTrackingController {
  constructor(private readonly callTrackingService: CallTrackingService) {}

  /**
   * API for LiveKit agent to send call status updates
   * Called from agent.py at key lifecycle moments
   */
  @Post('status')
  async updateCallStatus(@Body() statusData: CallStatusUpdateDto) {
    try {
      const result =
        await this.callTrackingService.updateCallStatus(statusData);

      return {
        success: true,
        message: 'Call status updated successfully',
        callId: result.callId,
        status: result.status,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * API for LiveKit agent to update call conversation in database
   * Called from agent.py for each conversation turn to persist in call record
   */
  @Post('update-conversation')
  async updateCallConversation(@Body() conversationData: UpdateCallConversationDto) {
    try {
      const result =
        await this.callTrackingService.updateCallConversation(conversationData);

      return {
        success: true,
        message: 'Call conversation updated successfully',
        callId: result.callId,
        conversationCount: result.conversationCount,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * API for LiveKit agent to send transcript data
   * Called from agent.py when transcriptions are available
   */
  @Post('transcript')
  async sendTranscript(@Body() transcriptData: TranscriptDto) {
    try {
      const result = await this.callTrackingService.updateCallTranscript(transcriptData);

      return {
        success: true,
        message: 'Transcript updated successfully',
        transcriptId: result.transcriptId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * API for LiveKit agent to send batch transcript data
   * Called from agent.py at the end of the call
   */
  @Post('transcripts/batch')
  async sendBatchTranscripts(@Body() batchTranscriptData: BatchTranscriptDto) {
    try {
      const result = await this.callTrackingService.updateCallBatchTranscripts(batchTranscriptData);

      return {
        success: true,
        message: 'Batch transcripts updated successfully',
        transcriptCount: result.transcriptCount,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * API to get call status (public endpoint - no authentication required)
   */
  @Get('call-status/:callId')
  async getCallStatusPublic(@Param('callId') callId: string) {
    const callData = await this.callTrackingService.getCallStatus(callId);

    if (!callData) {
      return {
        success: false,
        message: 'Call not found or no tracking data available',
      };
    }

    return {
      success: true,
      data: callData,
    };
  }

  /**
   * API to get real-time call status (authenticated endpoint)
   */
  @Get('status/:callId')
  @UseGuards(JwtAuthGuard)
  async getCallStatus(@Param('callId') callId: string) {
    const callData = await this.callTrackingService.getCallStatus(callId);

    if (!callData) {
      return {
        success: false,
        message: 'Call not found or no tracking data available',
      };
    }

    return {
      success: true,
      data: callData,
    };
  }

  /**
   * API to get real-time call status (authenticated endpoint for frontend)
   */
  @Get('status-auth/:callId')
  @UseGuards(JwtAuthGuard)
  async getCallStatusAuth(@Param('callId') callId: string) {
    const callData = await this.callTrackingService.getCallStatus(callId);

    if (!callData) {
      return {
        success: false,
        message: 'Call not found or no tracking data available',
      };
    }

    return {
      success: true,
      data: callData,
    };
  }

  /**
   * API to get conversation history for a call (public endpoint)
   * Returns the conversation from the call document
   */
  @Get('conversation/:callId')
  async getConversationHistoryPublic(@Param('callId') callId: string) {
    const conversation =
      await this.callTrackingService.getCallConversationFromDB(callId);

    return {
      success: true,
      data: conversation || [],
    };
  }

  /**
   * API to get conversation history for a call (authenticated endpoint)
   * Returns the conversation from the call document
   */
  @Get('conversation-auth/:callId')
  @UseGuards(JwtAuthGuard)
  async getConversationHistory(@Param('callId') callId: string) {
    const conversation =
      await this.callTrackingService.getCallConversationFromDB(callId);

    return {
      success: true,
      data: conversation || [],
    };
  }

  /**
   * API to get live conversation data by room name (for frontend)
   */
  @Get('live/:roomName')
  @UseGuards(JwtAuthGuard)
  async getLiveCallData(@Param('roomName') roomName: string) {
    const callData =
      await this.callTrackingService.getLiveCallDataByRoom(roomName);

    if (!callData) {
      return {
        success: false,
        message: 'No live call data found for this room',
      };
    }

    // Get status history for this call
    const statusHistory =
      await this.callTrackingService.getCallStatusHistoryByRoom(roomName);

    return {
      success: true,
      data: {
        ...callData,
        statusHistory,
      },
    };
  }

  /**
   * API to get all active calls with live data (for frontend dashboard)
   */
  @Get('active-calls')
  @UseGuards(JwtAuthGuard)
  async getActiveCalls() {
    const activeCalls = await this.callTrackingService.getAllActiveCalls();

    return {
      success: true,
      data: activeCalls,
    };
  }

  /**
   * API to get status history for a call
   */
  @Get('status-history/:callId')
  @UseGuards(JwtAuthGuard)
  async getCallStatusHistory(@Param('callId') callId: string) {
    const statusHistory =
      await this.callTrackingService.getCallStatusHistory(callId);

    return {
      success: true,
      data: statusHistory,
    };
  }

  /**
   * API to get status history for a call by room name
   */
  @Get('status-history/room/:roomName')
  @UseGuards(JwtAuthGuard)
  async getCallStatusHistoryByRoom(@Param('roomName') roomName: string) {
    const statusHistory =
      await this.callTrackingService.getCallStatusHistoryByRoom(roomName);

    return {
      success: true,
      data: statusHistory,
    };
  }

  /**
   * API to get call analytics and statistics
   */
  @Get('analytics')
  @UseGuards(JwtAuthGuard)
  async getCallAnalytics(
    @Query('timeframe') timeframe?: '1h' | '24h' | '7d' | '30d',
  ) {
    const analytics = await this.callTrackingService.getCallAnalytics(
      timeframe || '24h',
    );

    return {
      success: true,
      data: analytics,
    };
  }

  @Post('llm-logs')
  async saveLlmLogs(@Body() body: LlmLogsDto) {
    console.log('Received LLM logs:', body);
    const result = await this.callTrackingService.saveLlmHttpLogs(body);
    return {
      success: result.success,
      callId: result.callId,
      savedCount: result.savedCount,
      message: result.message,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Upload LLM logs as a file (supports gzip compression)
   * Replaces the JSON-based llm-logs endpoint for large log files
   */
  @Post('llm-logs/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads/llm-logs',
        filename: (req, file, cb) => {
          // Generate unique filename
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = file.originalname.split('.').pop();
          cb(null, `llm-logs-${uniqueSuffix}.${ext}`);
        },
      }),
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB max
      },
    }),
  )
  async uploadLlmLogsFile(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 50 * 1024 * 1024 }), // 50MB
        ],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
    @Body('roomName') roomName: string,
    @Body('phoneNumber') phoneNumber: string,
    @Body('compressed') compressed: string,
    @Body('timestamp') timestamp: string,
  ) {
    const logger = new Logger('CallTrackingController');

    try {
      logger.log(
        `📤 Received LLM log file upload: ${file.originalname} (${file.size} bytes)`,
      );

      const isCompressed = compressed === 'true';

      const result = await this.callTrackingService.processLlmLogFile({
        filePath: file.path,
        roomName,
        phoneNumber,
        compressed: isCompressed,
        timestamp,
      });

      return {
        success: true,
        callId: result.callId,
        savedCount: result.savedCount,
        message: 'LLM logs processed successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      logger.error(`Error processing LLM log file: ${error.message}`);
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Health check endpoint for agent connectivity
   */
  @Get('health')
  async healthCheck() {
    return {
      success: true,
      message: 'Call tracking API is operational',
      timestamp: new Date().toISOString(),
      endpoints: {
        status: 'POST /call-tracking/status',
        updateConversation: 'POST /call-tracking/update-conversation',
        getStatus: 'GET /call-tracking/status/:callId',
        getConversation: 'GET /call-tracking/conversation/:callId',
        getLive: 'GET /call-tracking/live/:roomName',
        getActive: 'GET /call-tracking/active-calls',
        analytics: 'GET /call-tracking/analytics',
      },
    };
  }
}
