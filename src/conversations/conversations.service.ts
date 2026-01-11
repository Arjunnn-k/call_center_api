import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Conversation,
  ConversationDocument,
} from '../entities/conversation.entity';
import { Call, CallDocument } from '../entities/call.entity';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { AddMessageDto } from './dto/add-message.dto';

@Injectable()
export class ConversationsService {
  constructor(
    @InjectModel(Conversation.name)
    private conversationModel: Model<ConversationDocument>,
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
  ) {}

  async getConversationByCallId(callId: string, brandId: string) {
    // Verify call exists and belongs to the brand
    const call = await this.callModel.findOne({ _id: callId, brand: brandId });

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    const conversation = await this.conversationModel
      .findOne({ call: callId })
      .populate('call', 'contact agent status');

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    return conversation;
  }

  async createOrUpdateConversation(
    createConversationDto: CreateConversationDto,
    brandId: string,
  ) {
    // Verify call exists and belongs to the brand
    const call = await this.callModel.findOne({
      _id: createConversationDto.callId,
      brand: brandId,
    });

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    // Check if conversation already exists
    let conversation = await this.conversationModel.findOne({
      call: createConversationDto.callId,
    });

    if (conversation) {
      // Update existing conversation
      const updateData: any = {};

      if (
        createConversationDto.messages &&
        Array.isArray(createConversationDto.messages)
      ) {
        updateData.messages = createConversationDto.messages;
      }

      if (createConversationDto.summary)
        updateData.summary = createConversationDto.summary;
      if (
        createConversationDto.keyPoints &&
        Array.isArray(createConversationDto.keyPoints)
      ) {
        updateData.keyPoints = createConversationDto.keyPoints;
      }
      if (createConversationDto.sentiment)
        updateData.sentiment = createConversationDto.sentiment;
      if (createConversationDto.duration)
        updateData.duration = createConversationDto.duration;

      conversation = await this.conversationModel.findOneAndUpdate(
        { call: createConversationDto.callId },
        updateData,
        { new: true, runValidators: true },
      );
    } else {
      // Create new conversation
      conversation = new this.conversationModel({
        call: createConversationDto.callId,
        messages: createConversationDto.messages || [],
        summary: createConversationDto.summary,
        keyPoints: createConversationDto.keyPoints || [],
        sentiment: createConversationDto.sentiment,
        duration: createConversationDto.duration || 0,
      });

      await conversation.save();
    }

    // Populate the conversation
    if (conversation) {
      await conversation.populate('call', 'contact agent status');
    }

    return conversation;
  }

  async addMessageToConversation(
    addMessageDto: AddMessageDto,
    brandId: string,
  ) {
    // Verify call exists and belongs to the brand
    const call = await this.callModel.findOne({
      _id: addMessageDto.callId,
      brand: brandId,
    });

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    // Find or create conversation
    let conversation = await this.conversationModel.findOne({
      call: addMessageDto.callId,
    });

    if (!conversation) {
      conversation = new this.conversationModel({
        call: addMessageDto.callId,
        messages: [],
        duration: 0,
      });
    }

    // Add new message
    const newMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      from: addMessageDto.message.from,
      text: addMessageDto.message.text,
      timestamp: new Date(),
      metadata: addMessageDto.message.metadata || {},
    };

    conversation.messages.push(newMessage);
    await conversation.save();

    // Populate the conversation
    await conversation.populate('call', 'contact agent status');

    return {
      conversation,
      newMessage,
    };
  }

  async getConversationAnalytics(brandId: string, query: any) {
    const { startDate, endDate, agentId } = query;

    const matchQuery: any = {};

    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
    }

    // Get conversations with call details
    const conversations = await this.conversationModel.aggregate([
      {
        $lookup: {
          from: 'calls',
          localField: 'call',
          foreignField: '_id',
          as: 'callDetails',
        },
      },
      {
        $unwind: '$callDetails',
      },
      {
        $match: {
          'callDetails.brand': brandId,
          ...(agentId && { 'callDetails.agent': agentId }),
          ...matchQuery,
        },
      },
      {
        $group: {
          _id: null,
          totalConversations: { $sum: 1 },
          avgDuration: { $avg: '$duration' },
          totalDuration: { $sum: '$duration' },
          avgMessageCount: { $avg: { $size: '$messages' } },
          sentimentBreakdown: {
            $push: '$sentiment',
          },
        },
      },
    ]);

    // Get sentiment analysis
    const sentimentStats = await this.conversationModel.aggregate([
      {
        $lookup: {
          from: 'calls',
          localField: 'call',
          foreignField: '_id',
          as: 'callDetails',
        },
      },
      {
        $unwind: '$callDetails',
      },
      {
        $match: {
          'callDetails.brand': brandId,
          ...(agentId && { 'callDetails.agent': agentId }),
          ...matchQuery,
          sentiment: { $exists: true, $ne: null },
        },
      },
      {
        $group: {
          _id: '$sentiment',
          count: { $sum: 1 },
        },
      },
    ]);

    // Get message type breakdown
    const messageStats = await this.conversationModel.aggregate([
      {
        $lookup: {
          from: 'calls',
          localField: 'call',
          foreignField: '_id',
          as: 'callDetails',
        },
      },
      {
        $unwind: '$callDetails',
      },
      {
        $match: {
          'callDetails.brand': brandId,
          ...(agentId && { 'callDetails.agent': agentId }),
          ...matchQuery,
        },
      },
      {
        $unwind: '$messages',
      },
      {
        $group: {
          _id: '$messages.from',
          count: { $sum: 1 },
        },
      },
    ]);

    return {
      overview: conversations[0] || {
        totalConversations: 0,
        avgDuration: 0,
        totalDuration: 0,
        avgMessageCount: 0,
      },
      sentimentBreakdown: sentimentStats,
      messageBreakdown: messageStats,
    };
  }
}
