import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  AgentInstructions,
  AgentInstructionsDocument,
} from "../entities/agent-instructions.entity";
import { CreateAgentInstructionsDto } from "./dto/create-agent-instructions.dto";
import { UpdateAgentInstructionsDto } from "./dto/update-agent-instructions.dto";

@Injectable()
export class AgentInstructionsService {
  constructor(
    @InjectModel(AgentInstructions.name)
    private agentInstructionsModel: Model<AgentInstructionsDocument>
  ) {}

  async create(
    createDto: CreateAgentInstructionsDto
  ): Promise<AgentInstructionsDocument> {
    // If setting as default, unset other defaults for the same brand and conversationId
    if (createDto.isDefault) {
      await this.agentInstructionsModel.updateMany(
        {
          brand: createDto.brand,
          conversationId: createDto.conversationId || 0,
          isDefault: true,
        },
        { isDefault: false }
      );
    }

    const instructions = new this.agentInstructionsModel(createDto);
    return instructions.save();
  }

  async findAll(
    brandId?: string,
    conversationId?: number
  ): Promise<AgentInstructions[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    if (conversationId !== undefined) {
      query.conversationId = conversationId;
    }
    return this.agentInstructionsModel
      .find(query)
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<AgentInstructionsDocument> {
    const instructions = await this.agentInstructionsModel.findById(id).exec();
    if (!instructions) {
      throw new NotFoundException(`Agent instructions with ID ${id} not found`);
    }
    return instructions;
  }

  async findDefault(
    brandId?: string,
    conversationId?: number
  ): Promise<AgentInstructions | null> {
    // Simplified: Just find by conversationId, ignore isDefault and brandId
    if (conversationId === undefined) {
      return null;
    }
    const query: any = { conversationId, isActive: true };
    return this.agentInstructionsModel.findOne(query).exec();
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<AgentInstructions | null> {
    const query: any = { conversationId };
    if (brandId) {
      query.brand = brandId;
    }
    return this.agentInstructionsModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateAgentInstructionsDto
  ): Promise<AgentInstructionsDocument> {
    const instructions = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand and conversationId
    if (updateDto.isDefault) {
      await this.agentInstructionsModel.updateMany(
        {
          brand: instructions.brand,
          conversationId: instructions.conversationId || 0,
          isDefault: true,
          _id: { $ne: id },
        },
        { isDefault: false }
      );
    }

    Object.assign(instructions, updateDto);
    return instructions.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.agentInstructionsModel
      .deleteOne({ _id: id })
      .exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Agent instructions with ID ${id} not found`);
    }
  }
}
