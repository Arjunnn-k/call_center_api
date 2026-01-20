import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  ConversationFlow,
  ConversationFlowDocument,
} from "../entities/conversation-flow.entity";
import { CreateConversationFlowDto } from "./dto/create-conversation-flow.dto";
import { UpdateConversationFlowDto } from "./dto/update-conversation-flow.dto";

@Injectable()
export class ConversationFlowService {
  constructor(
    @InjectModel(ConversationFlow.name)
    private conversationFlowModel: Model<ConversationFlowDocument>
  ) {}

  async create(
    createDto: CreateConversationFlowDto
  ): Promise<ConversationFlowDocument> {
    // If setting as default, unset other defaults for the same brand and conversationId
    if (createDto.isDefault) {
      await this.conversationFlowModel.updateMany(
        {
          brand: createDto.brand,
          conversationId: createDto.conversationId || 0,
          isDefault: true,
        },
        { isDefault: false }
      );
    }

    const flow = new this.conversationFlowModel(createDto);
    return flow.save();
  }

  async findAll(
    brandId?: string,
    conversationId?: number
  ): Promise<ConversationFlow[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    if (conversationId !== undefined) {
      query.conversationId = conversationId;
    }
    return this.conversationFlowModel
      .find(query)
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<ConversationFlowDocument> {
    const flow = await this.conversationFlowModel.findById(id).exec();
    if (!flow) {
      throw new NotFoundException(`Conversation flow with ID ${id} not found`);
    }
    return flow;
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<ConversationFlow | null> {
    const query: any = { conversationId };
    if (brandId) {
      query.brand = brandId;
    }
    return this.conversationFlowModel.findOne(query).exec();
  }

  async findDefault(
    brandId?: string,
    conversationId?: number
  ): Promise<ConversationFlow | null> {
    // Simplified: Just find by conversationId, ignore isDefault and brandId
    if (conversationId === undefined) {
      return null;
    }
    const query: any = { conversationId, isActive: true };
    return this.conversationFlowModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateConversationFlowDto
  ): Promise<ConversationFlowDocument> {
    const flow = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand and conversationId
    if (updateDto.isDefault) {
      await this.conversationFlowModel.updateMany(
        {
          brand: flow.brand,
          conversationId: flow.conversationId,
          isDefault: true,
          _id: { $ne: id },
        },
        { isDefault: false }
      );
    }

    Object.assign(flow, updateDto);
    return flow.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.conversationFlowModel
      .deleteOne({ _id: id })
      .exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Conversation flow with ID ${id} not found`);
    }
  }
}
