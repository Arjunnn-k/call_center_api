import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { LogMonitoringService } from './log-monitoring.service';
import { CallTrackingService } from '../call-tracking/call-tracking.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface LogSubscription {
  callId: string;
  socket: Socket;
  lastLogIndex: number;
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
  namespace: '/live-logs',
})
export class LiveLogsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(LiveLogsGateway.name);
  private subscriptions: Map<string, LogSubscription[]> = new Map(); // callId -> subscriptions
  private socketCallMap: Map<string, string> = new Map(); // socketId -> callId
  private logStreamInterval: NodeJS.Timeout | null = null;

  constructor(
    private logMonitoringService: LogMonitoringService,
    private callTrackingService: CallTrackingService,
  ) {
    // Start periodic log streaming
    this.startLogStreaming();
  }

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    this.unsubscribeFromCall(client);
  }

  @SubscribeMessage('subscribe-to-call')
  async handleSubscribeToCall(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { callId: string; token?: string },
  ) {
    try {
      // TODO: Validate JWT token if needed
      // For now, we'll trust the connection since the frontend should be authenticated

      const { callId } = data;

      if (!callId) {
        client.emit('error', { message: 'Call ID is required' });
        return;
      }

      // Unsubscribe from previous call if any
      this.unsubscribeFromCall(client);

      // Get current tracking data
      const trackingData = this.logMonitoringService.getCallTrackingData(callId);

      if (!trackingData) {
        // Still allow subscription even if no tracking data yet
        // The call might start later
        this.logger.log(`No tracking data found for call ${callId}, but allowing subscription`);
      }

      // Add subscription
      if (!this.subscriptions.has(callId)) {
        this.subscriptions.set(callId, []);
      }

      const subscription: LogSubscription = {
        callId,
        socket: client,
        lastLogIndex: trackingData ? trackingData.logs.length : 0,
      };

      this.subscriptions.get(callId)!.push(subscription);
      this.socketCallMap.set(client.id, callId);

      // Send initial data
      if (trackingData) {
        // Get status history for this call
        const statusHistory = await this.callTrackingService.getCallStatusHistory(callId);

        client.emit('call-status', {
          callId,
          status: trackingData.status,
          startTime: trackingData.startTime,
          endTime: trackingData.endTime,
          phoneNumber: trackingData.phoneNumber,
          roomName: trackingData.roomName,
          statusHistory,
        });

        // Send all existing logs
        client.emit('logs-batch', {
          callId,
          logs: trackingData.logs.map((log, index) => ({
            ...log,
            index,
          })),
        });
      } else {
        client.emit('call-status', {
          callId,
          status: 'not_started',
          message: 'Waiting for call to start...',
        });
      }

      client.emit('subscription-confirmed', { callId });
      this.logger.log(`Client ${client.id} subscribed to call ${callId}`);

    } catch (error) {
      this.logger.error(`Error subscribing to call: ${error.message}`);
      client.emit('error', { message: 'Failed to subscribe to call logs' });
    }
  }

  @SubscribeMessage('unsubscribe-from-call')
  handleUnsubscribeFromCall(@ConnectedSocket() client: Socket) {
    this.unsubscribeFromCall(client);
    client.emit('unsubscription-confirmed');
  }

  private unsubscribeFromCall(client: Socket) {
    const callId = this.socketCallMap.get(client.id);
    if (callId) {
      const subscriptions = this.subscriptions.get(callId);
      if (subscriptions) {
        const index = subscriptions.findIndex(sub => sub.socket.id === client.id);
        if (index > -1) {
          subscriptions.splice(index, 1);
          if (subscriptions.length === 0) {
            this.subscriptions.delete(callId);
          }
        }
      }
      this.socketCallMap.delete(client.id);
      this.logger.log(`Client ${client.id} unsubscribed from call ${callId}`);
    }
  }

  private startLogStreaming() {
    // Stream new logs every 500ms
    this.logStreamInterval = setInterval(() => {
      this.streamNewLogs();
    }, 500);

    this.logger.log('Started real-time log streaming');
  }

  private streamNewLogs() {
    // Get all active calls with tracking
    const activeCallsTracking = this.logMonitoringService.getActiveCallsStatus();

    for (const [callId, trackingData] of Object.entries(activeCallsTracking)) {
      const subscriptions = this.subscriptions.get(callId);
      if (!subscriptions || subscriptions.length === 0) continue;

      // Check each subscription for new logs
      for (const subscription of subscriptions) {
        const newLogs = trackingData.logs.slice(subscription.lastLogIndex);

        if (newLogs.length > 0) {
          // Send new logs to this client
          subscription.socket.emit('new-logs', {
            callId,
            logs: newLogs.map((log, index) => ({
              ...log,
              index: subscription.lastLogIndex + index,
            })),
          });

          // Update subscription's last log index
          subscription.lastLogIndex = trackingData.logs.length;
        }

        // Send status updates if status changed
        subscription.socket.emit('call-status-update', {
          callId,
          status: trackingData.status,
          startTime: trackingData.startTime,
          endTime: trackingData.endTime,
        });
      }
    }
  }

  // Method to broadcast status changes to all subscribers of a call
  broadcastCallStatusChange(callId: string, status: string, data?: any) {
    const subscriptions = this.subscriptions.get(callId);
    if (subscriptions) {
      for (const subscription of subscriptions) {
        subscription.socket.emit('call-status-change', {
          callId,
          status,
          timestamp: new Date(),
          ...data,
        });
      }
    }
  }

  // Method to get current subscription stats
  getSubscriptionStats() {
    const stats = {
      totalSubscriptions: 0,
      callsBeingWatched: this.subscriptions.size,
      activeConnections: this.socketCallMap.size,
      subscriptionDetails: {} as any,
    };

    for (const [callId, subscriptions] of this.subscriptions.entries()) {
      stats.totalSubscriptions += subscriptions.length;
      stats.subscriptionDetails[callId] = {
        subscriberCount: subscriptions.length,
        socketIds: subscriptions.map(sub => sub.socket.id),
      };
    }

    return stats;
  }

  onModuleDestroy() {
    if (this.logStreamInterval) {
      clearInterval(this.logStreamInterval);
      this.logStreamInterval = null;
    }
    this.logger.log('Live logs gateway destroyed');
  }
}