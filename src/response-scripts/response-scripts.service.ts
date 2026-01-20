import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import {
  ResponseScripts,
  ResponseScriptsDocument,
} from "../entities/response-scripts.entity";
import { CreateResponseScriptsDto } from "./dto/create-response-scripts.dto";
import { UpdateResponseScriptsDto } from "./dto/update-response-scripts.dto";

@Injectable()
export class ResponseScriptsService {
  constructor(
    @InjectModel(ResponseScripts.name)
    private responseScriptsModel: Model<ResponseScriptsDocument>
  ) {}

  async create(
    createDto: CreateResponseScriptsDto
  ): Promise<ResponseScriptsDocument> {
    // If setting as default, unset other defaults for the same brand and conversationId
    if (createDto.isDefault) {
      await this.responseScriptsModel.updateMany(
        {
          brand: createDto.brand,
          conversationId: createDto.conversationId || 0,
          isDefault: true,
        },
        { isDefault: false }
      );
    }

    const scripts = new this.responseScriptsModel(createDto);
    return scripts.save();
  }

  async findAll(
    brandId?: string,
    conversationId?: number
  ): Promise<ResponseScripts[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    if (conversationId !== undefined) {
      query.conversationId = conversationId;
    }
    return this.responseScriptsModel.find(query).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<ResponseScriptsDocument> {
    const scripts = await this.responseScriptsModel.findById(id).exec();
    if (!scripts) {
      throw new NotFoundException(`Response scripts with ID ${id} not found`);
    }
    return scripts;
  }

  async findDefault(
    brandId?: string,
    conversationId?: number
  ): Promise<ResponseScripts | null> {
    // Simplified: Just find by conversationId, ignore isDefault and brandId
    if (conversationId === undefined) {
      return null;
    }
    const query: any = { conversationId, isActive: true };
    return this.responseScriptsModel.findOne(query).exec();
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<ResponseScripts | null> {
    const query: any = { conversationId, isActive: true };
    if (brandId) {
      // Handle both ObjectId string and brand object with id field
      query.$or = [
        { brand: brandId },
        { "brand.id": brandId },
        { brand: new Types.ObjectId(brandId) },
      ];
    }
    return this.responseScriptsModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateResponseScriptsDto
  ): Promise<ResponseScriptsDocument> {
    const scripts = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand and conversationId
    if (updateDto.isDefault) {
      await this.responseScriptsModel.updateMany(
        {
          brand: scripts.brand,
          conversationId: scripts.conversationId || 0,
          isDefault: true,
          _id: { $ne: id },
        },
        { isDefault: false }
      );
    }

    Object.assign(scripts, updateDto);
    return scripts.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.responseScriptsModel
      .deleteOne({ _id: id })
      .exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Response scripts with ID ${id} not found`);
    }
  }
}
