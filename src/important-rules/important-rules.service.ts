import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  ImportantRules,
  ImportantRulesDocument,
} from "../entities/important-rules.entity";
import { CreateImportantRulesDto } from "./dto/create-important-rules.dto";
import { UpdateImportantRulesDto } from "./dto/update-important-rules.dto";

@Injectable()
export class ImportantRulesService {
  constructor(
    @InjectModel(ImportantRules.name)
    private importantRulesModel: Model<ImportantRulesDocument>
  ) {}

  async create(
    createDto: CreateImportantRulesDto
  ): Promise<ImportantRulesDocument> {
    // If setting as default, unset other defaults for the same brand and conversationId
    if (createDto.isDefault) {
      await this.importantRulesModel.updateMany(
        {
          brand: createDto.brand,
          conversationId: createDto.conversationId || 0,
          isDefault: true,
        },
        { isDefault: false }
      );
    }

    const rules = new this.importantRulesModel(createDto);
    return rules.save();
  }

  async findAll(
    brandId?: string,
    conversationId?: number
  ): Promise<ImportantRules[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    if (conversationId !== undefined) {
      query.conversationId = conversationId;
    }
    return this.importantRulesModel.find(query).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<ImportantRulesDocument> {
    const rules = await this.importantRulesModel.findById(id).exec();
    if (!rules) {
      throw new NotFoundException(`Important rules with ID ${id} not found`);
    }
    return rules;
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<ImportantRules | null> {
    const query: any = { conversationId };
    if (brandId) {
      query.brand = brandId;
    }
    return this.importantRulesModel.findOne(query).exec();
  }

  async findDefault(
    brandId?: string,
    conversationId?: number
  ): Promise<ImportantRules | null> {
    // Simplified: Just find by conversationId, ignore isDefault and brandId
    if (conversationId === undefined) {
      return null;
    }
    const query: any = { conversationId, isActive: true };
    return this.importantRulesModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateImportantRulesDto
  ): Promise<ImportantRulesDocument> {
    const rules = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand and conversationId
    if (updateDto.isDefault) {
      await this.importantRulesModel.updateMany(
        {
          brand: rules.brand,
          conversationId: rules.conversationId,
          isDefault: true,
          _id: { $ne: id },
        },
        { isDefault: false }
      );
    }

    Object.assign(rules, updateDto);
    return rules.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.importantRulesModel.deleteOne({ _id: id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Important rules with ID ${id} not found`);
    }
  }
}
