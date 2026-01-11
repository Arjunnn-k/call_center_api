import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { CallQueueService } from './call-queue.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LiveLogsGateway } from '../log-monitoring/live-logs.gateway';

@Controller('call-queue')
@UseGuards(JwtAuthGuard)
export class CallQueueController {
  constructor(
    private readonly callQueueService: CallQueueService,
    private readonly liveLogsGateway: LiveLogsGateway,
  ) {}

  @Get('status')
  async getQueueStatus() {
    return this.callQueueService.getQueueStatus();
  }

  @Get('metrics')
  async getDetailedMetrics() {
    return this.callQueueService.getDetailedQueueMetrics();
  }

  @Get('status-enhanced')
  async getEnhancedQueueStatus() {
    return this.callQueueService.getEnhancedQueueStatus();
  }

  @Get('active-calls-tracking')
  async getActiveCallsWithTracking() {
    return this.callQueueService.getActiveCallsWithTracking();
  }

  @Get('call-tracking/:callId')
  async getCallTrackingData(@Param('callId') callId: string) {
    const trackingData = this.callQueueService.getCallTrackingData(callId);
    if (!trackingData) {
      return { message: 'No tracking data found for this call' };
    }
    return trackingData;
  }

  @Get('live-logs/connection-info')
  getLiveLogsConnectionInfo() {
    return {
      websocketUrl: '/live-logs',
      events: {
        subscribe: 'subscribe-to-call',
        unsubscribe: 'unsubscribe-from-call',
        getStatus: 'get-call-status',
      },
      responses: {
        newLogs: 'new-logs',
        callStatus: 'call-status',
        callStatusUpdate: 'call-status-update',
        subscriptionConfirmed: 'subscription-confirmed',
        error: 'error',
      },
    };
  }

  @Get('live-logs/subscription-stats')
  getLiveLogsSubscriptionStats() {
    return this.liveLogsGateway.getSubscriptionStats();
  }

  @Post('process-manual')
  async processQueueManually() {
    return this.callQueueService.processQueueManually();
  }

  @Post('update-call-status/:callId')
  async updateCallStatus(
    @Param('callId') callId: string,
    @Body() updateData: {
      status: 'completed' | 'failed';
      notes?: string;
      duration?: number;
    },
  ) {
    return this.callQueueService.updateCallStatus(
      callId,
      updateData.status,
      updateData.notes,
      updateData.duration,
    );
  }

}