import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CallTrackingService } from './call-tracking.service';
import { Call, CallDocument } from '../entities/call.entity';
import { CallStatusLog, CallStatusLogDocument } from '../entities/call-status-log.entity';
import { CallStatusUpdateDto } from './call-tracking.controller';

describe('CallTrackingService', () => {
  let service: CallTrackingService;
  let callModel: Model<CallDocument>;
  let callStatusLogModel: Model<CallStatusLogDocument>;

  const mockCallModel = {
    findOne: jest.fn().mockReturnValue({
      populate: jest.fn().mockReturnValue({
        exec: jest.fn(),
      }),
    }),
    findByIdAndUpdate: jest.fn(),
    countDocuments: jest.fn(),
  };

  const mockCallStatusLogModel = {
    find: jest.fn(),
    save: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CallTrackingService,
        {
          provide: getModelToken(Call.name),
          useValue: mockCallModel,
        },
        {
          provide: getModelToken(CallStatusLog.name),
          useValue: mockCallStatusLogModel,
        },
      ],
    }).compile();

    service = module.get<CallTrackingService>(CallTrackingService);
    callModel = module.get<Model<CallDocument>>(getModelToken(Call.name));
    callStatusLogModel = module.get<Model<CallStatusLogDocument>>(
      getModelToken(CallStatusLog.name),
    );

    // Clear all mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('updateCallStatus', () => {
    const mockCallId = '68dba717b531b6f5e34fc146';
    const mockPhoneNumber = '+919358214529';
    const mockRoomName = 'room-test-123';

    beforeEach(() => {
      mockCallModel.findOne.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: mockCallId,
            status: 'scheduled',
          }),
        }),
      });
      mockCallModel.findByIdAndUpdate.mockResolvedValue({
        _id: mockCallId,
        status: 'in_progress',
      });
    });

    it('should handle "starting" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'starting' as any,
        timestamp: Date.now().toString(),
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('callId');
      expect(result).toHaveProperty('status', 'starting');
      expect(result).toHaveProperty('roomName', mockRoomName);
    });

    it('should handle "participant_joined" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'participant_joined' as any,
        timestamp: Date.now().toString(),
        participantId: 'participant-123',
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'participant_joined');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'in_progress',
        }),
      );
    });

    it('should handle "audio_connected" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'audio_connected' as any,
        timestamp: Date.now().toString(),
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'audio_connected');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'in_progress',
        }),
      );
    });

    it('should handle "in_progress" status and set startedAt', async () => {
      const timestamp = Date.now().toString();
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp,
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'in_progress');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'in_progress',
          startedAt: expect.any(Date),
        }),
      );
    });

    it('should handle "completed" status with duration', async () => {
      // First set in_progress to establish startTime
      const startTimestamp = Date.now().toString();
      await service.updateCallStatus({
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp: startTimestamp,
      });

      // Then complete the call
      const endTimestamp = (Date.now() + 5000).toString();
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'completed' as any,
        timestamp: endTimestamp,
        duration: 5,
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'completed');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'completed',
          completedAt: expect.any(Date),
          duration: 5,
        }),
      );
    });

    it('should handle "failed" status with error message', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'failed' as any,
        timestamp: Date.now().toString(),
        errorMessage: 'Connection timeout',
      };

      // Set up the call to have endTime
      await service.updateCallStatus({
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp: Date.now().toString(),
      });

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'failed');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'failed',
          completedAt: expect.any(Date),
          notes: 'Failed: Connection timeout',
        }),
      );
    });

    it('should handle "participant_disconnected" status', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'participant_disconnected' as any,
        timestamp: Date.now().toString(),
        errorMessage: 'User hung up',
      };

      // Set up the call with in_progress first
      await service.updateCallStatus({
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp: Date.now().toString(),
      });

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'participant_disconnected');
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'failed',
          completedAt: expect.any(Date),
          notes: 'Failed: User hung up',
        }),
      );
    });

    it('should handle invalid timestamp gracefully', async () => {
      const statusData: CallStatusUpdateDto = {
        roomName: mockRoomName,
        phoneNumber: mockPhoneNumber,
        status: 'in_progress' as any,
        timestamp: 'invalid-timestamp',
      };

      const result = await service.updateCallStatus(statusData);

      expect(result).toHaveProperty('status', 'in_progress');
      // Should not crash and should still update
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalled();
    });

    it('should create temporary call ID when call not found in database', async () => {
      mockCallModel.findOne.mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      });

      const statusData: CallStatusUpdateDto = {
        roomName: 'new-room',
        phoneNumber: '+1234567890',
        status: 'starting' as any,
        timestamp: Date.now().toString(),
      };

      const result = await service.updateCallStatus(statusData);

      expect(result.callId).toMatch(/^temp_/);
      expect(result.status).toBe('starting');
    });
  });

  describe('getAllActiveCalls', () => {
    it('should return list of active calls', async () => {
      // Create some test calls
      await service.updateCallStatus({
        roomName: 'room-1',
        phoneNumber: '+1111111111',
        status: 'in_progress' as any,
        timestamp: Date.now().toString(),
      });

      await service.updateCallStatus({
        roomName: 'room-2',
        phoneNumber: '+2222222222',
        status: 'starting' as any,
        timestamp: Date.now().toString(),
      });

      const activeCalls = await service.getAllActiveCalls();

      expect(activeCalls).toBeInstanceOf(Array);
      expect(activeCalls.length).toBeGreaterThan(0);
    });
  });

  describe('getCallStatus', () => {
    it('should return call status by callId', async () => {
      const mockCallId = '68dba717b531b6f5e34fc146';
      await service.updateCallStatus({
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        status: 'in_progress' as any,
        timestamp: Date.now().toString(),
      });

      const callStatus = await service.getCallStatus(mockCallId);

      expect(callStatus).toBeDefined();
    });

    it('should return null for non-existent call', async () => {
      const callStatus = await service.getCallStatus('non-existent-id');

      expect(callStatus).toBeNull();
    });
  });
});