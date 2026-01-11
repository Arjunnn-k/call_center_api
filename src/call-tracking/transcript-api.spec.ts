import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { CallTrackingService } from './call-tracking.service';
import { CallTrackingController } from './call-tracking.controller';
import { Model } from 'mongoose';
import { Call } from '../entities/call.entity';
import { CallStatusLog } from '../entities/call-status-log.entity';

describe('Transcript API', () => {
  let service: CallTrackingService;
  let controller: CallTrackingController;
  let callModel: Model<Call>;

  const mockCallModel = {
    findOne: jest.fn(),
    find: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findById: jest.fn(),
    countDocuments: jest.fn(),
    updateMany: jest.fn(),
  };

  const mockCallStatusLogModel = {
    create: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockCall = {
    _id: { toString: () => '68dcfbce302f5ca8b5efa34d' },
    room: 'room-test',
    status: 'completed',
    transcript: '',
    contact: {
      phone: '+919358214529',
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CallTrackingController],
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
    controller = module.get<CallTrackingController>(CallTrackingController);
    callModel = module.get<Model<Call>>(getModelToken(Call.name));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('updateCallTranscriptSimple', () => {
    it('should successfully update transcript when call is found by room name', async () => {
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: 'Hello, I want to know about Honda Activa pricing.',
        isFinal: true,
        metadata: { test: true },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockCall),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(true);
      expect(result.callId).toBe('68dcfbce302f5ca8b5efa34d');
      expect(mockCallModel.findOne).toHaveBeenCalledWith({ room: 'room-test' });
      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalled();
    });

    it('should find call by phone number when room name lookup fails', async () => {
      const transcriptData = {
        roomName: 'room-not-found',
        phoneNumber: '+919358214529',
        speaker: 'agent',
        text: 'Namaste! How can I help you?',
        isFinal: true,
        metadata: { test: true },
      };

      // First call (room lookup) returns null
      mockCallModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(null),
      });

      // Second call (phone lookup) returns array with matching call
      mockCallModel.find.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([mockCall]),
        }),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(true);
      expect(result.callId).toBe('68dcfbce302f5ca8b5efa34d');
      expect(mockCallModel.find).toHaveBeenCalledWith({
        $or: [
          { status: 'in_progress' },
          { status: 'completed' },
          { status: 'failed' },
          { status: 'starting' },
          { status: 'participant_joined' },
        ],
      });
    });

    it('should return error when call is not found', async () => {
      const transcriptData = {
        roomName: 'room-not-found',
        phoneNumber: '+919999999999',
        speaker: 'customer',
        text: 'Hello',
        isFinal: true,
        metadata: { test: true },
      };

      // Room lookup fails
      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      });

      // Phone lookup also fails
      mockCallModel.find.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Call not found for this room or phone number');
    });

    it('should append transcript to existing transcript', async () => {
      const existingTranscript = 'Previous transcript data';
      const callWithTranscript = { ...mockCall, transcript: existingTranscript };

      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: 'New transcript data',
        isFinal: true,
        metadata: { test: true },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(callWithTranscript),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...callWithTranscript, transcript: 'updated' }),
      });

      await service.updateCallTranscriptSimple(transcriptData);

      expect(mockCallModel.findByIdAndUpdate).toHaveBeenCalledWith(
        '68dcfbce302f5ca8b5efa34d',
        {
          $set: {
            transcript: expect.stringContaining(existingTranscript),
          },
        },
        { new: true },
      );
    });
  });

  describe('sendTranscript endpoint', () => {
    it('should accept transcript data and return success', async () => {
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: 'Hello, I want to know about Honda Activa pricing.',
        isFinal: true,
        metadata: { test: true },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockCall),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await controller.sendTranscript(transcriptData);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Transcript updated successfully');
      expect(result.callId).toBe('68dcfbce302f5ca8b5efa34d');
    });

    it('should handle errors gracefully', async () => {
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: 'Hello',
        isFinal: true,
        metadata: { test: true },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const result = await controller.sendTranscript(transcriptData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
    });
  });

  describe('getCallTranscripts', () => {
    it('should retrieve transcripts for a specific call', async () => {
      const callId = '68dcfbce302f5ca8b5efa34d';
      const mockTranscript = 'Test transcript data';

      mockCallModel.findById.mockReturnValue({
        select: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ transcript: mockTranscript }),
        }),
      });

      const result = await service.getCallTranscripts(callId);

      expect(result.success).toBe(true);
      expect(result.transcripts).toBe(mockTranscript);
      expect(result.callId).toBe(callId);
    });

    it('should return error when call is not found', async () => {
      const callId = 'non-existent-id';

      mockCallModel.findById.mockReturnValue({
        select: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      });

      const result = await service.getCallTranscripts(callId);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Call not found');
    });
  });

  describe('Edge cases', () => {
    it('should handle empty transcript data', async () => {
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: '',
        isFinal: true,
        metadata: {},
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockCall),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(true);
    });

    it('should handle large transcript data', async () => {
      const largeText = 'A'.repeat(10000); // 10KB of text
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'system',
        text: largeText,
        isFinal: true,
        metadata: { large: true },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockCall),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(true);
    });

    it('should handle special characters in transcript', async () => {
      const transcriptData = {
        roomName: 'room-test',
        phoneNumber: '+919358214529',
        speaker: 'customer',
        text: 'नमस्ते! मैं Honda Activa के बारे में जानना चाहता हूं।',
        isFinal: true,
        metadata: { language: 'hindi' },
      };

      mockCallModel.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockCall),
      });

      mockCallModel.findByIdAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ ...mockCall, transcript: 'test transcript' }),
      });

      const result = await service.updateCallTranscriptSimple(transcriptData);

      expect(result.success).toBe(true);
    });
  });
});
