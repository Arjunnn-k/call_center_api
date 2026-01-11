import { Controller, Post, Body } from '@nestjs/common';
import { CallTrackingService } from './call-tracking/call-tracking.service';

@Controller('emergency-transcript')
export class EmergencyTranscriptController {
  constructor(private readonly callTrackingService: CallTrackingService) {}

  @Post('batch')
  async sendBatchTranscripts(@Body() batchTranscriptData: any) {
    console.log(`🚨 [EMERGENCY] Received batch transcripts:`, JSON.stringify({
      roomName: batchTranscriptData.roomName,
      phoneNumber: batchTranscriptData.phoneNumber,
      transcriptCount: batchTranscriptData.transcripts?.length || 0,
      timestamp: batchTranscriptData.timestamp
    }, null, 2));
    
    try {
      const result = await this.callTrackingService.updateCallBatchTranscripts(batchTranscriptData);

      console.log(`🚨 [EMERGENCY] Batch transcripts update result:`, JSON.stringify(result, null, 2));

      return {
        success: true,
        message: 'Emergency batch transcripts updated successfully',
        transcriptCount: result.transcriptCount,
        callId: result.callId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error(`🚨 [EMERGENCY] Error in batch transcripts update:`, error);
      return {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
