import { Test, TestingModule } from '@nestjs/testing';
import { CallTrackingController } from './call-tracking.controller';
import { CallTrackingService } from './call-tracking.service';
import { CallStatusUpdateDto, ConversationDataDto } from './call-tracking.controller';

describe('CallTrackingController', () => {
  let controller: CallTrackingController;
  let service: CallTrackingService;

  const mockCallTrackingService = {
    updateCallStatus: jest.fn(),
    logConversation: jest.fn(),
    getCallStatus: jest.fn(),
    getConversationHistory: jest.fn(),
    getLiveCallDataByRoom: jest.fn(),
    getAllActiveCalls: jest.fn(),
    getCallAnalytics: jest.fn(),
    getCallStatusHistory: jest.fn(),
    getCallStatusHistoryByRoom: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CallTrackingController],
      providers: [
        {
          provide: CallTrackingService,
          useValue: mockCallTrackingService,
        },
      ],
    }).compile();

    controller = module.get<CallTrackingController>(CallTrackingController);
    service = module.get<CallTrackingService>(CallTrackingService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('updateCallStatus', () => {
    const mockCallId = '68dba717b531b6f5e34fc146';
    const mockRoomName = 'room-test-123';
    const mockPhoneNumber = '+919358214529';

    it('should accept "starting" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'starting' as any,
        timestamp: Date.now().toString(),
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'starting',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Call status updated successfully');
      expect(result.callId).toBe(mockCallId);
      expect(result.status).toBe('starting');
      expect(service.updateCallStatus).toHaveBeenCalledWith(statusData);
    });

    it('should accept "participant_joined" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'participant_joined' as any,
        timestamp: Date.now().toString(),
        participantId: 'participant-123',
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'participant_joined',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('participant_joined');
    });

    it('should accept "audio_connected" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'audio_connected' as any,
        timestamp: Date.now().toString(),
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'audio_connected',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('audio_connected');
    });

    it('should accept "in_progress" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp: Date.now().toString(),
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'in_progress',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('in_progress');
    });

    it('should accept "completed" status with duration', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'completed' as any,
        timestamp: Date.now().toString(),
        duration: 64521,
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'completed',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(service.updateCallStatus).toHaveBeenCalledWith(statusData);
    });

    it('should accept "failed" status with error message', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'failed' as any,
        timestamp: Date.now().toString(),
        errorMessage: 'Connection timeout',
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'failed',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('failed');
    });

    it('should accept "participant_disconnected" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'participant_disconnected' as any,
        timestamp: Date.now().toString(),
        errorMessage: 'User hung up',
      };

      mockCallTrackingService.updateCallStatus.mockResolvedValue({
        callId: mockCallId,
        status: 'participant_disconnected',
        roomName: mockRoomName,
      });

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(true);
      expect(result.status).toBe('participant_disconnected');
    });

    it('should handle errors gracefully', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'starting' as any,
        timestamp: Date.now().toString(),
      };

      mockCallTrackingService.updateCallStatus.mockRejectedValue(
        new Error('Database connection failed'),
      );

      const result = await controller.updateCallStatus(statusData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database connection failed');
    });
  });

  describe('logConversation', () => {
    it('should log conversation data', async () => {
      const conversationData: ConversationDataDto = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        timestamp: Date.now().toString(),
        speaker: 'agent',
        message: 'Hello, how can I help you?',
      };

      mockCallTrackingService.logConversation.mockResolvedValue({
        id: 'conv-123',
        conversationCount: 1,
      });

      const result = await controller.logConversation(conversationData);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Conversation logged successfully');
      expect(result.conversationId).toBe('conv-123');
    });

    it('should handle conversation logging errors', async () => {
      const conversationData: ConversationDataDto = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        timestamp: Date.now().toString(),
        speaker: 'customer',
        message: 'I need help',
      };

      mockCallTrackingService.logConversation.mockRejectedValue(
        new Error('Failed to log'),
      );

      const result = await controller.logConversation(conversationData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to log');
    });
  });

  describe('getCallStatus', () => {
    it('should return call status', async () => {
      const mockCallData = {
        callId: '68dba717b531b6f5e34fc146',
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        status: 'in_progress',
        lastUpdate: new Date(),
        conversationCount: 5,
      };

      mockCallTrackingService.getCallStatus.mockResolvedValue(mockCallData);

      const result = await controller.getCallStatus('68dba717b531b6f5e34fc146');

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockCallData);
    });

    it('should handle call not found', async () => {
      mockCallTrackingService.getCallStatus.mockResolvedValue(null);

      const result = await controller.getCallStatus('non-existent-id');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Call not found or no tracking data available');
    });
  });

  describe('getActiveCalls', () => {
    it('should return active calls list', async () => {
      const mockActiveCalls = [
        {
          callId: '1',
          roomName: 'room-1',
          phoneNumber: '+1111111111',
          status: 'in_progress',
          lastUpdate: new Date(),
          conversationCount: 3,
        },
        {
          callId: '2',
          roomName: 'room-2',
          phoneNumber: '+2222222222',
          status: 'starting',
          lastUpdate: new Date(),
          conversationCount: 0,
        },
      ];

      mockCallTrackingService.getAllActiveCalls.mockResolvedValue(mockActiveCalls);

      const result = await controller.getActiveCalls();

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
    });
  });

  describe('getCallAnalytics', () => {
    it('should return analytics for default timeframe', async () => {
      const mockAnalytics = {
        timeframe: '24h',
        database: { total: 100, completed: 80, failed: 20 },
        live: { active: 5 },
      };

      mockCallTrackingService.getCallAnalytics.mockResolvedValue(mockAnalytics);

      const result = await controller.getCallAnalytics();

      expect(result.success).toBe(true);
      expect(result.data.timeframe).toBe('24h');
      expect(service.getCallAnalytics).toHaveBeenCalledWith('24h');
    });

    it('should return analytics for custom timeframe', async () => {
      const mockAnalytics = {
        timeframe: '7d',
        database: { total: 500, completed: 400, failed: 100 },
        live: { active: 10 },
      };

      mockCallTrackingService.getCallAnalytics.mockResolvedValue(mockAnalytics);

      const result = await controller.getCallAnalytics('7d');

      expect(result.success).toBe(true);
      expect(result.data.timeframe).toBe('7d');
      expect(service.getCallAnalytics).toHaveBeenCalledWith('7d');
    });
  });

  describe('healthCheck', () => {
    it('should return health status', async () => {
      const result = await controller.healthCheck();

      expect(result.success).toBe(true);
      expect(result.message).toBe('Call tracking API is operational');
      expect(result.endpoints).toBeDefined();
    });
  });
});