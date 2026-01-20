import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  ConversationTemplate,
  ConversationTemplateDocument,
} from "../entities/conversation-template.entity";
import { CreateConversationTemplateDto } from "./dto/create-conversation-template.dto";
import { UpdateConversationTemplateDto } from "./dto/update-conversation-template.dto";
import { UploadConversationDto } from "./dto/upload-conversation.dto";
import { AgentInstructionsService } from "../agent-instructions/agent-instructions.service";
import { ResponseScriptsService } from "../response-scripts/response-scripts.service";
import { ConversationFlowService } from "../conversation-flow/conversation-flow.service";
import { ImportantRulesService } from "../important-rules/important-rules.service";
import { ConversationScenariosService } from "../conversation-scenarios/conversation-scenarios.service";

@Injectable()
export class ConversationTemplatesService {
  constructor(
    @InjectModel(ConversationTemplate.name)
    private conversationTemplateModel: Model<ConversationTemplateDocument>,
    private agentInstructionsService: AgentInstructionsService,
    private responseScriptsService: ResponseScriptsService,
    private conversationFlowService: ConversationFlowService,
    private importantRulesService: ImportantRulesService,
    private conversationScenariosService: ConversationScenariosService
  ) {}

  async create(
    createDto: CreateConversationTemplateDto
  ): Promise<ConversationTemplate> {
    // If setting as default, unset other defaults for the same brand
    if (createDto.isDefault) {
      await this.conversationTemplateModel.updateMany(
        { brand: createDto.brand, isDefault: true },
        { isDefault: false }
      );
    }

    const template = new this.conversationTemplateModel(createDto);
    return template.save();
  }

  async findAll(brandId?: string): Promise<ConversationTemplate[]> {
    const query: any = {};
    if (brandId) {
      query.brand = brandId;
    }
    return this.conversationTemplateModel.find(query).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<ConversationTemplateDocument> {
    const template = await this.conversationTemplateModel.findById(id).exec();
    if (!template) {
      throw new NotFoundException(`Conversation template with ID ${id} not found`);
    }
    return template;
  }

  async findByConversationId(
    conversationId: number,
    brandId?: string
  ): Promise<ConversationTemplate | null> {
    const query: any = { conversationId };
    if (brandId) {
      query.brand = brandId;
    }
    return this.conversationTemplateModel.findOne(query).exec();
  }

  async update(
    id: string,
    updateDto: UpdateConversationTemplateDto
  ): Promise<ConversationTemplateDocument> {
    const template = await this.findOne(id);

    // If setting as default, unset other defaults for the same brand
    if (updateDto.isDefault) {
      await this.conversationTemplateModel.updateMany(
        { brand: template.brand, isDefault: true, _id: { $ne: id } },
        { isDefault: false }
      );
    }

    Object.assign(template, updateDto);
    return template.save();
  }

  async remove(id: string): Promise<void> {
    const result = await this.conversationTemplateModel.deleteOne({ _id: id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Conversation template with ID ${id} not found`);
    }
  }

  /**
   * Upload a conversation JSON file and split it into the appropriate collections
   */
  async uploadConversation(uploadDto: UploadConversationDto): Promise<any> {
    const { conversationId, brandId, name, description, data } = uploadDto;

    try {
      const results: {
        conversationId: number;
        agentInstructions: any;
        responseScripts: any;
        conversationFlow: any;
        importantRules: any;
        conversationScenarios: any;
      } = {
        conversationId,
        agentInstructions: null,
        responseScripts: null,
        conversationFlow: null,
        importantRules: null,
        conversationScenarios: null,
      };

      // 1. Create Agent Instructions
      const agentInstructions = {
        name: name ? `${name} - Instructions` : `Conversation ${conversationId} - Instructions`,
        description: description || `Agent instructions for conversation ${conversationId}`,
        conversationId,
        brand: brandId || '',
        instructions: {
          identity: data.identity || '',
          style: data.style || {},
          response_guidelines: data.response_guidelines || [],
          contextual_awareness: data.contextual_awareness || {},
          agent_info: data.agent_info || {},
          critical_rules: data.critical_rules || '',
        },
        isActive: true,
        isDefault: conversationId === 0,
      };

      results.agentInstructions = await this.agentInstructionsService.create(agentInstructions);

      // 2. Create Response Scripts
      // Convert task_and_goals to response_guidance if available
      let responseGuidance = {};
      if (data.task_and_goals) {
        responseGuidance = this.convertTaskAndGoalsToResponseGuidance(data.task_and_goals);
      }

      const responseScripts = {
        name: name ? `${name} - Scripts` : `Conversation ${conversationId} - Scripts`,
        description: description || `Response scripts for conversation ${conversationId}`,
        conversationId,
        brand: brandId || '',
        scripts: {
          response_guidance: responseGuidance,
        },
        isActive: true,
        isDefault: conversationId === 0,
      };

      results.responseScripts = await this.responseScriptsService.create(responseScripts);

      // 3. Create Conversation Flow
      // Convert task_and_goals to intent_responses if available
      let intentResponses = {};
      if (data.task_and_goals) {
        intentResponses = this.convertTaskAndGoalsToIntentResponses(data.task_and_goals);
      }

      const conversationFlow = {
        name: name ? `${name} - Flow` : `Conversation ${conversationId} - Flow`,
        description: description || `Conversation flow for conversation ${conversationId}`,
        conversationId,
        brand: '',
        flowData: {
          intent_responses: intentResponses,
          task_and_goals: data.task_and_goals || {},
          conversation_flow_guidance: data.conversation_flow_guidance || {},
        },
        isActive: true,
        isDefault: conversationId === 0,
      };

      results.conversationFlow = await this.conversationFlowService.create(conversationFlow);

      // 4. Create Important Rules
      const importantRules = {
        name: name ? `${name} - Rules` : `Conversation ${conversationId} - Rules`,
        description: description || `Important rules for conversation ${conversationId}`,
        conversationId,
        brand: '',
        rules: {
          error_handling: data.error_handling || [],
          timeout_handling: data.timeout_handling || {},
        },
        isActive: true,
        isDefault: conversationId === 0,
      };

      results.importantRules = await this.importantRulesService.create(importantRules);

      // 5. Create Conversation Scenarios (if available)
      if (data.interruption_handlers) {
        const conversationScenarios = {
          name: name ? `${name} - Scenarios` : `Conversation ${conversationId} - Scenarios`,
          description: description || `Conversation scenarios for conversation ${conversationId}`,
          conversationId,
          brand: '',
          scenarios: {
            interruption_handlers: data.interruption_handlers,
          },
          isActive: true,
          isDefault: conversationId === 0,
        };

        results.conversationScenarios = await this.conversationScenariosService.create(
          conversationScenarios
        );
      }

      return {
        success: true,
        message: 'Conversation uploaded successfully',
        data: results,
      };
    } catch (error) {
      throw new BadRequestException(`Failed to upload conversation: ${error.message}`);
    }
  }

  /**
   * Convert task_and_goals structure to response_guidance format
   */
  private convertTaskAndGoalsToResponseGuidance(taskAndGoals: any): any {
    const responseGuidance = {};

    for (const [key, section] of Object.entries(taskAndGoals)) {
      const guidanceKey = key.toUpperCase();
      const sectionData = section as any;

      // Handle script sections
      if (sectionData['script']) {
        responseGuidance[guidanceKey] = {
          example: sectionData['script'],
          style: sectionData['note'] || '',
          notes: sectionData['description'] || '',
        };
      }

      // Handle intro_script (for rapid fire sections)
      if (sectionData['intro_script']) {
        responseGuidance[`${guidanceKey}_INTRO`] = {
          example: sectionData['intro_script'],
          style: 'Brief introduction to section',
          notes: '',
        };
      }

      // Handle questions within sections
      if (sectionData['questions']) {
        sectionData['questions'].forEach((question, idx) => {
          const questionKey = `${guidanceKey}_Q${idx + 1}`;
          responseGuidance[questionKey] = {
            example: question['text'],
            style: question['type'] || 'open_response',
            notes: question['note'] || '',
          };

          // Handle follow-up questions
          if (question['follow_up_if_yes']) {
            responseGuidance[`${questionKey}_FOLLOWUP_YES`] = {
              example: question['follow_up_if_yes'],
              style: 'Follow up if yes',
              notes: '',
            };
          }
          if (question['follow_up_if_no']) {
            responseGuidance[`${questionKey}_FOLLOWUP_NO`] = {
              example: question['follow_up_if_no'],
              style: 'Follow up if no',
              notes: '',
            };
          }
        });
      }
    }

    return responseGuidance;
  }

  /**
   * Convert task_and_goals structure to intent_responses format
   */
  private convertTaskAndGoalsToIntentResponses(taskAndGoals: any): any {
    const intentResponses = {};
    const sections = Object.keys(taskAndGoals);

    sections.forEach((key, idx) => {
      const intentName = key;
      const section = taskAndGoals[key];
      const nextSection = sections[idx + 1];

      intentResponses[intentName] = {
        description: section['description'] || section['note'] || '',
        response_guidance_key: key.toUpperCase(),
        follow_up_intents: nextSection ? [nextSection] : [],
      };
    });

    return intentResponses;
  }
}
