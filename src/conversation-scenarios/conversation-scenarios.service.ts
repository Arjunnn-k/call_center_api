import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  ConversationScenarios,
  ConversationScenariosDocument,
} from "../entities/conversation-scenarios.entity";
import { CreateConversationScenariosDto } from "./dto/create-conversation-scenarios.dto";
import { UpdateConversationScenariosDto } from "./dto/update-conversation-scenarios.dto";

@Injectable()
export class ConversationScenariosService {
  constructor(
    @InjectModel(ConversationScenarios.name)
    private conversationScenariosModel: Model<ConversationScenariosDocument>
  ) {}

  async create(
    createDto: CreateConversationScenariosDto
  ): Promise<ConversationScenarios> {
    // If setting as default, unset other defaults for the same brand
    if (createDto.isDefault) {
      await this.conversationScenariosModel.updateMany(
        { brand: createDto.brand, isDefault: true },
        { isDefault: false }
      );
    }

    const scenarios = new this.conversationScenariosModel(createDto);
    return scenarios.save();
  }

  async findAll(brandId?: string): Promise<ConversationScenarios[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    return this.conversationScenariosModel
      .find(query)
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<ConversationScenariosDocument> {
    const scenarios = await this.conversationScenariosModel.findById(id).exec();
    if (!scenarios) {
      throw new NotFoundException(
        `Conversation scenarios with ID ${id} not found`
      );
    }
    return scenarios;
  }

  async findDefault(
    brandId?: string,
    conversationId?: number
  ): Promise<ConversationScenarios | null> {
    // Simplified: Just find by conversationId, ignore isDefault and brandId
    if (conversationId === undefined) {
      return null;
    }
    const query: any = { conversationId, isActive: true };
    return this.conversationScenariosModel.findOne(query).exec();
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<ConversationScenarios | null> {
    const query: any = { conversationId, isActive: true };
    if (brandId) {
      query.brand = brandId;
    }
    return this.conversationScenariosModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateConversationScenariosDto
  ): Promise<ConversationScenariosDocument> {
    const scenarios = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand
    if (updateDto.isDefault) {
      await this.conversationScenariosModel.updateMany(
        { brand: scenarios.brand, isDefault: true, _id: { $ne: id } },
        { isDefault: false }
      );
    }

    Object.assign(scenarios, updateDto);
    return scenarios.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.conversationScenariosModel
      .deleteOne({ _id: id })
      .exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(
        `Conversation scenarios with ID ${id} not found`
      );
    }
  }
}
