import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  ConversationTemplate,
  ConversationTemplateDocument,
} from '../schemas/conversation.schema';
import {
  CreateConversationDto,
  UpdateConversationDto,
  GetConversationByBrandDto,
} from '../conversations/dto/conversation.dto';

@Injectable()
export class ConversationTemplatesService {
  constructor(
    @InjectModel(ConversationTemplate.name)
    private conversationModel: Model<ConversationTemplateDocument>,
  ) {}

  async createConversationTemplate(
    createConversationDto: CreateConversationDto,
  ): Promise<ConversationTemplate> {
    // Check if conversation template with same name already exists
    const existingConversation = await this.conversationModel.findOne({
      name: createConversationDto.name,
    });

    if (existingConversation) {
      throw new ConflictException(
        'Conversation template with this name already exists',
      );
    }

    const conversation = new this.conversationModel({
      ...createConversationDto,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return await conversation.save();
  }

  async getAllConversationTemplates(): Promise<ConversationTemplate[]> {
    return await this.conversationModel.find().sort({ createdAt: -1 });
  }

  async getConversationTemplateById(id: string): Promise<ConversationTemplate> {
    const conversation = await this.conversationModel.findById(id);

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    return conversation;
  }

  async getConversationTemplateByName(
    name: string,
  ): Promise<ConversationTemplate> {
    const conversation = await this.conversationModel.findOne({ name });

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    return conversation;
  }

  async getConversationTemplatesByBrand(
    getConversationByBrandDto: GetConversationByBrandDto,
  ): Promise<ConversationTemplate[]> {
    const query: any = { brand: getConversationByBrandDto.brand };

    if (getConversationByBrandDto.isActive !== undefined) {
      query.isActive = getConversationByBrandDto.isActive;
    }

    return await this.conversationModel.find(query).sort({ createdAt: -1 });
  }

  async updateConversationTemplate(
    id: string,
    updateConversationDto: UpdateConversationDto,
  ): Promise<ConversationTemplate> {
    const conversation = await this.conversationModel.findById(id);

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    // Check if name is being updated and if it conflicts with existing
    if (
      updateConversationDto.name &&
      updateConversationDto.name !== conversation.name
    ) {
      const existingConversation = await this.conversationModel.findOne({
        name: updateConversationDto.name,
        _id: { $ne: id },
      });

      if (existingConversation) {
        throw new ConflictException(
          'Conversation template with this name already exists',
        );
      }
    }

    const updatedConversation = await this.conversationModel.findByIdAndUpdate(
      id,
      {
        ...updateConversationDto,
        updatedAt: new Date(),
      },
      { new: true, runValidators: true },
    );

    if (!updatedConversation) {
      throw new NotFoundException('Conversation template not found');
    }

    return updatedConversation;
  }

  async deleteConversationTemplate(id: string): Promise<void> {
    const conversation = await this.conversationModel.findById(id);

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    await this.conversationModel.findByIdAndDelete(id);
  }

  async activateConversationTemplate(
    id: string,
  ): Promise<ConversationTemplate> {
    const conversation = await this.conversationModel.findByIdAndUpdate(
      id,
      { isActive: true, updatedAt: new Date() },
      { new: true },
    );

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    return conversation;
  }

  async deactivateConversationTemplate(
    id: string,
  ): Promise<ConversationTemplate> {
    const conversation = await this.conversationModel.findByIdAndUpdate(
      id,
      { isActive: false, updatedAt: new Date() },
      { new: true },
    );

    if (!conversation) {
      throw new NotFoundException('Conversation template not found');
    }

    return conversation;
  }

  async getActiveConversationTemplateByBrand(
    brand: string,
  ): Promise<ConversationTemplate> {
    try {
      console.log(
        `Searching for active conversation template for brand: ${brand}`,
      );

      const conversation = await this.conversationModel
        .findOne({
          brand,
          isActive: true,
        })
        .sort({ updatedAt: -1 });

      console.log(`Found conversation:`, conversation ? 'Yes' : 'No');

      if (!conversation) {
        // Try to find any conversation for this brand (even if not active)
        const anyConversation = await this.conversationModel.findOne({ brand });
        if (anyConversation) {
          console.log(
            `Found inactive conversation for brand ${brand}, activating it...`,
          );
          anyConversation.isActive = true;
          await anyConversation.save();
          return anyConversation;
        }

        throw new NotFoundException(
          `No conversation template found for brand: ${brand}`,
        );
      }

      return conversation;
    } catch (error) {
      console.error(
        `Error in getActiveConversationTemplateByBrand for brand ${brand}:`,
        error,
      );
      throw error;
    }
  }

  async searchConversationTemplates(
    searchTerm: string,
    brand?: string,
  ): Promise<ConversationTemplate[]> {
    const query: any = {
      $or: [
        { name: { $regex: searchTerm, $options: 'i' } },
        { description: { $regex: searchTerm, $options: 'i' } },
        { brand: { $regex: searchTerm, $options: 'i' } },
      ],
    };

    if (brand) {
      query.brand = brand;
    }

    return await this.conversationModel.find(query).sort({ createdAt: -1 });
  }
}
