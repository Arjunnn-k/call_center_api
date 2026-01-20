import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  ResponseTemplate,
  ResponseTemplateDocument,
} from "../schemas/response-template.schema";
import {
  CreateResponseTemplateDto,
  UpdateResponseTemplateDto,
  GetResponseTemplateByBrandDto,
} from "./dto/response-template.dto";
import { Call, CallDocument } from "../entities/call.entity";
import { CallinsightsIntegrationService } from "./callinsights-integration.service";

@Injectable()
export class ResponseTemplatesService {
  private readonly logger = new Logger(ResponseTemplatesService.name);

  constructor(
    @InjectModel(ResponseTemplate.name)
    private responseTemplateModel: Model<ResponseTemplateDocument>,
    @InjectModel(Call.name)
    private callModel: Model<CallDocument>,
    private callinsightsIntegration: CallinsightsIntegrationService
  ) {}

  async createResponseTemplate(
    createResponseTemplateDto: CreateResponseTemplateDto
  ): Promise<ResponseTemplate> {
    // Check if response template with same name already exists
    const existingTemplate = await this.responseTemplateModel.findOne({
      name: createResponseTemplateDto.name,
    });

    if (existingTemplate) {
      throw new ConflictException(
        "Response template with this name already exists"
      );
    }

    const template = new this.responseTemplateModel({
      ...createResponseTemplateDto,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return await template.save();
  }

  async getAllResponseTemplates(): Promise<ResponseTemplate[]> {
    return await this.responseTemplateModel.find().sort({ createdAt: -1 });
  }

  async getResponseTemplateById(id: string): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel.findById(id);

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    return template;
  }

  async getResponseTemplateByName(name: string): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel.findOne({ name });

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    return template;
  }

  async getResponseTemplatesByBrand(
    getResponseTemplateByBrandDto: GetResponseTemplateByBrandDto
  ): Promise<ResponseTemplate[]> {
    const query: any = { brand: getResponseTemplateByBrandDto.brand };

    if (getResponseTemplateByBrandDto.isActive !== undefined) {
      query.isActive = getResponseTemplateByBrandDto.isActive;
    }

    return await this.responseTemplateModel.find(query).sort({ createdAt: -1 });
  }

  async updateResponseTemplate(
    id: string,
    updateResponseTemplateDto: UpdateResponseTemplateDto
  ): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel.findById(id);

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    // Check if name is being updated and if it conflicts with existing
    if (
      updateResponseTemplateDto.name &&
      updateResponseTemplateDto.name !== template.name
    ) {
      const existingTemplate = await this.responseTemplateModel.findOne({
        name: updateResponseTemplateDto.name,
        _id: { $ne: id },
      });

      if (existingTemplate) {
        throw new ConflictException(
          "Response template with this name already exists"
        );
      }
    }

    const updatedTemplate = await this.responseTemplateModel.findByIdAndUpdate(
      id,
      {
        ...updateResponseTemplateDto,
        updatedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    if (!updatedTemplate) {
      throw new NotFoundException("Response template not found");
    }

    return updatedTemplate;
  }

  async deleteResponseTemplate(id: string): Promise<void> {
    const template = await this.responseTemplateModel.findById(id);

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    await this.responseTemplateModel.findByIdAndDelete(id);
  }

  async activateResponseTemplate(id: string): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel.findByIdAndUpdate(
      id,
      { isActive: true, updatedAt: new Date() },
      { new: true }
    );

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    return template;
  }

  async deactivateResponseTemplate(id: string): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel.findByIdAndUpdate(
      id,
      { isActive: false, updatedAt: new Date() },
      { new: true }
    );

    if (!template) {
      throw new NotFoundException("Response template not found");
    }

    return template;
  }

  async getActiveResponseTemplateByBrand(
    brand: string
  ): Promise<ResponseTemplate> {
    const template = await this.responseTemplateModel
      .findOne({
        brand,
        isActive: true,
      })
      .sort({ updatedAt: -1 });

    if (!template) {
      throw new NotFoundException(
        `No active response template found for brand: ${brand}`
      );
    }

    return template;
  }

  async searchResponseTemplates(
    searchTerm: string,
    brand?: string
  ): Promise<ResponseTemplate[]> {
    const query: any = {
      $or: [
        { name: { $regex: searchTerm, $options: "i" } },
        { description: { $regex: searchTerm, $options: "i" } },
        { brand: { $regex: searchTerm, $options: "i" } },
        { "fields.name": { $regex: searchTerm, $options: "i" } },
        { "fields.description": { $regex: searchTerm, $options: "i" } },
      ],
    };

    if (brand) {
      query.brand = brand;
    }

    return await this.responseTemplateModel.find(query).sort({ createdAt: -1 });
  }

  async getActiveResponseTemplates(): Promise<ResponseTemplate[]> {
    return await this.responseTemplateModel
      .find({ isActive: true })
      .sort({ createdAt: -1 });
  }

  /**
   * Process a call with a response template from callinsights
   */
  async processCallWithTemplate(
    callId: string,
    templateId: string
  ): Promise<any> {
    // Get the call
    const call = await this.callModel.findById(callId);
    if (!call) {
      throw new NotFoundException("Call not found");
    }

    // Check if call has S3 URL
    if (!call.s3Url) {
      throw new NotFoundException("Call does not have an S3 recording URL");
    }

    // Check if already processing
    if (
      call.templateProcessing?.processingStatus === "processing" ||
      call.templateProcessing?.processingStatus === "pending"
    ) {
      return {
        message: "Call is already being processed",
        callId: call._id,
        processingStatus: call.templateProcessing.processingStatus,
        callinsightsCallId: call.templateProcessing.callinsightsCallId,
      };
    }

    // Initialize template processing
    call.templateProcessing = {
      templateId,
      processingStatus: "pending",
    };
    await call.save();

    try {
      // Get contact info for metadata
      const contact = (call.contact as any)?.toObject?.() || call.contact;

      // Process with callinsights
      // Note: make_id and lead_id are optional - only send if explicitly needed
      const result = await this.callinsightsIntegration.processWithTemplate({
        response_id: templateId,
        s3_url: call.s3Url,
        name: contact?.name || `Call-${callId}`,
        // make_id and lead_id are not required - omitting them
      });

      // Update call with processing info
      call.templateProcessing = {
        templateId,
        templateName: result.templateName,
        callinsightsCallId: result.callDetailsId,
        processingStatus: result.processingStatus,
      };
      await call.save();

      this.logger.log(
        `Call ${callId} processing started with template ${templateId}`
      );

      return {
        callId: call._id,
        templateId: result.templateId,
        templateName: result.templateName,
        callinsightsCallId: result.callDetailsId,
        processingStatus: result.processingStatus,
        message: result.message,
      };
    } catch (error: any) {
      // Update call with error
      call.templateProcessing = {
        ...call.templateProcessing,
        processingStatus: "failed",
        error: error.message,
      };
      await call.save();

      this.logger.error(
        `Error processing call ${callId} with template: ${error.message}`
      );

      throw error;
    }
  }

  /**
   * Get processing status for a call
   */
  async getCallProcessingStatus(callId: string): Promise<any> {
    const call = await this.callModel.findById(callId);
    if (!call) {
      throw new NotFoundException("Call not found");
    }

    if (!call.templateProcessing?.callinsightsCallId) {
      throw new NotFoundException(
        "Call has not been processed with a template"
      );
    }

    try {
      // Get latest status from callinsights
      const status = await this.callinsightsIntegration.getProcessingStatus(
        call.templateProcessing.callinsightsCallId
      );

      // Filter transcription to only store Merged Transcript
      let filteredTranscription = status.transcription;
      if (Array.isArray(status.transcription)) {
        const mergedTranscript = status.transcription.find(
          (t: any) => t.model === "Merged Transcript"
        );
        if (mergedTranscript) {
          filteredTranscription = [mergedTranscript];
        }
      }

      // Update call with latest status
      call.templateProcessing = {
        ...call.templateProcessing,
        processingStatus: status.processingStatus,
        extractedData: status.extractedData,
        transcription: filteredTranscription, // Only merged transcript
        analytics: status.analytics,
        processedAt:
          status.processingStatus === "completed" ? new Date() : undefined,
        error: status.error,
      };
      await call.save();

      return {
        ...status,
        transcription: filteredTranscription, // Only merged transcript
        callId:
          (call._id as any)?.toString() ||
          call.id?.toString() ||
          String(call._id),
      };
    } catch (error: any) {
      this.logger.error(
        `Error getting processing status for call ${callId}: ${error.message}`
      );
      throw error;
    }
  }

  /**
   * Process call for transcription only (without template)
   */
  async processForTranscriptionOnly(
    callId: string,
    s3Url: string,
    phoneNumber?: string
  ): Promise<{
    callDetailsId: string;
    processingStatus: string;
    message: string;
  }> {
    const call = await this.callModel.findById(callId);
    if (!call) {
      throw new NotFoundException("Call not found");
    }

    // Call callinsights transcription-only endpoint
    const result = await this.callinsightsIntegration.processForTranscription(
      s3Url,
      callId,
      phoneNumber
    );

    // Update call with processing info
    call.templateProcessing = {
      ...call.templateProcessing,
      callinsightsCallId: result.callDetailsId,
      processingStatus: result.processingStatus as
        | "pending"
        | "processing"
        | "completed"
        | "failed",
    };
    await call.save();

    return result;
  }

  /**
   * Get transcription status for transcription-only call
   */
  async getTranscriptionStatus(callId: string): Promise<any> {
    const call = await this.callModel.findById(callId);
    if (!call) {
      throw new NotFoundException("Call not found");
    }

    if (!call.templateProcessing?.callinsightsCallId) {
      throw new NotFoundException(
        "Call has not been processed for transcription"
      );
    }

    try {
      // Get latest status from callinsights using transcription endpoint
      const status = await this.callinsightsIntegration.getTranscriptionStatus(
        call.templateProcessing.callinsightsCallId
      );

      // Determine processing status
      // If transcription exists, treat as completed even if status is 0
      const hasTranscription =
        status.transcription &&
        (Array.isArray(status.transcription)
          ? status.transcription.length > 0
          : true);

      const processingStatus =
        status.processingStatus ||
        (hasTranscription
          ? "completed"
          : status.status === 1
            ? "completed"
            : status.status === 2
              ? "failed"
              : "processing");

      // Filter transcription to only store Merged Transcript
      let filteredTranscription = status.transcription;
      if (Array.isArray(status.transcription)) {
        const mergedTranscript = status.transcription.find(
          (t: any) => t.model === "Merged Transcript"
        );
        if (mergedTranscript) {
          filteredTranscription = [mergedTranscript];
          this.logger.log(
            `✅ Storing only Merged Transcript (filtered from ${status.transcription.length} transcripts)`
          );
        }
      }

      // Update call with latest status
      call.templateProcessing = {
        ...call.templateProcessing,
        processingStatus: processingStatus,
        transcription: filteredTranscription, // Only merged transcript
        analytics: status.analytics,
        processedAt:
          processingStatus === "completed" || status.status === 1
            ? new Date()
            : undefined,
        error: status.error,
      };
      await call.save();

      this.logger.log(
        `📋 Updated call ${callId} transcription status: ${processingStatus}, hasTranscription=${!!status.transcription}, status=${status.status}`
      );

      return {
        ...status,
        processingStatus: processingStatus,
        callId: String(call._id),
      };
    } catch (error: any) {
      this.logger.error(
        `Error getting transcription status for call ${callId}: ${error.message}`
      );
      throw error;
    }
  }

  /**
   * Get all templates from callinsights
   */
  async getCallinsightsTemplates(status?: number): Promise<any[]> {
    return await this.callinsightsIntegration.getAllTemplates(status);
  }

  /**
   * Get a template from callinsights by ID
   */
  async getCallinsightsTemplateById(templateId: string): Promise<any> {
    return await this.callinsightsIntegration.getTemplateById(templateId);
  }
}
