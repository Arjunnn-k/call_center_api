import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import axios, { AxiosInstance } from "axios";

export interface ProcessWithTemplateRequest {
  response_id: string; // Template ID from callinsights
  s3_url: string;
  name?: string;
  make_id?: string;
  lead_id?: string;
}

export interface ProcessWithTemplateResponse {
  callDetailsId: string;
  templateId: string;
  templateName: string;
  processingStatus: "processing" | "completed" | "failed";
  message: string;
}

export interface ProcessingStatusResponse {
  callId?: string;
  processingStatus?: "pending" | "processing" | "completed" | "failed";
  status?: number; // For call processing API: 0=pending, 1=completed, 2=failed
  templateId?: string;
  templateName?: string;
  extractedData?: Record<string, any>;
  transcription?: any;
  analytics?: any;
  error?: string;
  createdAt?: string;
  updatedAt?: string;
}

@Injectable()
export class CallinsightsIntegrationService {
  private readonly logger = new Logger(CallinsightsIntegrationService.name);
  private readonly axiosInstance: AxiosInstance;
  private readonly callinsightsApiUrl: string;

  constructor(private configService: ConfigService) {
    this.callinsightsApiUrl =
      this.configService.get<string>("callinsights.apiUrl") ||
      process.env.CALLINSIGHTS_API_URL ||
      "http://localhost:3009"; // Default fallback

    this.axiosInstance = axios.create({
      baseURL: this.callinsightsApiUrl,
      timeout: 30000, // 30 seconds
      headers: {
        "Content-Type": "application/json",
      },
    });

    this.logger.log(
      `Callinsights integration initialized with API URL: ${this.callinsightsApiUrl}`
    );
  }

  /**
   * Process an S3 audio file using a response template from callinsights
   */
  async processWithTemplate(
    request: ProcessWithTemplateRequest
  ): Promise<ProcessWithTemplateResponse> {
    try {
      this.logger.log(
        `Processing call with template ${request.response_id} for S3 URL: ${request.s3_url}`
      );

      // Build request body with only provided fields
      const requestBody: any = {
        response_id: request.response_id,
        s3_url: request.s3_url,
      };

      if (request.name) {
        requestBody.name = request.name;
      }

      // Only include make_id and lead_id if explicitly provided
      if (request.make_id) {
        requestBody.make_id = request.make_id;
      }

      if (request.lead_id) {
        requestBody.lead_id = request.lead_id;
      }

      const response =
        await this.axiosInstance.post<ProcessWithTemplateResponse>(
          "/api/v1/response-templates/process",
          requestBody
        );

      this.logger.log(
        `Template processing started: ${response.data.callDetailsId}`
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(
        `Error processing with template: ${error.message}`,
        error.stack
      );

      if (error.response) {
        throw new Error(
          `Callinsights API error: ${error.response.status} - ${error.response.data?.message || error.response.statusText}`
        );
      }

      if (error.request) {
        throw new Error(
          "Callinsights API is not reachable. Please check the API URL and network connectivity."
        );
      }

      throw new Error(
        `Failed to process with template: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get processing status for a call that was processed with a template
   */
  async getProcessingStatus(
    callDetailsId: string
  ): Promise<ProcessingStatusResponse> {
    try {
      this.logger.log(`Getting processing status for call: ${callDetailsId}`);

      const response = await this.axiosInstance.get<ProcessingStatusResponse>(
        `/api/v1/response-templates/process/status/${callDetailsId}`
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(
        `Error getting processing status: ${error.message}`,
        error.stack
      );

      if (error.response) {
        if (error.response.status === 404) {
          throw new Error("Processing record not found");
        }
        throw new Error(
          `Callinsights API error: ${error.response.status} - ${error.response.data?.message || error.response.statusText}`
        );
      }

      if (error.request) {
        throw new Error(
          "Callinsights API is not reachable. Please check the API URL and network connectivity."
        );
      }

      throw new Error(
        `Failed to get processing status: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get all available templates from callinsights
   */
  async getAllTemplates(status?: number): Promise<any[]> {
    try {
      const params = status !== undefined ? { status } : {};
      const response = await this.axiosInstance.get(
        "/api/v1/response-templates",
        {
          params,
        }
      );

      return response.data.data || response.data || [];
    } catch (error: any) {
      this.logger.error(
        `Error fetching templates from callinsights: ${error.message}`,
        error.stack
      );

      if (error.response) {
        throw new Error(
          `Callinsights API error: ${error.response.status} - ${error.response.data?.message || error.response.statusText}`
        );
      }

      throw new Error(`Failed to fetch templates: ${error.message}`);
    }
  }

  /**
   * Get a template by ID from callinsights
   */
  async getTemplateById(templateId: string): Promise<any> {
    try {
      const response = await this.axiosInstance.get(
        `/api/v1/response-templates/${templateId}`
      );

      return response.data.data || response.data;
    } catch (error: any) {
      this.logger.error(
        `Error fetching template from callinsights: ${error.message}`,
        error.stack
      );

      if (error.response?.status === 404) {
        throw new Error("Template not found in callinsights");
      }

      throw new Error(
        `Failed to fetch template: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Process call for transcription only (without template)
   * Uses the call processing API endpoint
   */
  async processForTranscription(
    s3Url: string,
    callId: string,
    phoneNumber?: string
  ): Promise<{
    callDetailsId: string;
    processingStatus: string;
    message: string;
  }> {
    try {
      this.logger.log(
        `Processing call ${callId} for transcription only (no template) with S3 URL: ${s3Url}`
      );

      // Use call processing API which doesn't require a template
      const requestBody: any = {
        s3_url: s3Url,
        name: `Call-${callId}`,
        lead_id: phoneNumber || callId,
        make_id: "1", // Default make_id, can be made configurable
      };

      const response = await this.axiosInstance.post<{
        success: boolean;
        data: {
          lead_id: string;
          callDetailsId: string;
          processingStatus: string;
          message: string;
        };
        message: string;
      }>("/api/v1/call-processing/process", requestBody);

      this.logger.log(
        `Transcription processing started: ${response.data.data.callDetailsId}`
      );

      return {
        callDetailsId: response.data.data.callDetailsId,
        processingStatus: response.data.data.processingStatus,
        message: response.data.message,
      };
    } catch (error: any) {
      this.logger.error(
        `Error processing for transcription: ${error.message}`,
        error.stack
      );

      if (error.response) {
        throw new Error(
          `Callinsights API error: ${error.response.status} - ${error.response.data?.message || error.response.statusText}`
        );
      }

      if (error.request) {
        throw new Error(
          "Callinsights API is not reachable. Please check the API URL and network connectivity."
        );
      }

      throw new Error(
        `Failed to process for transcription: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get processing status for transcription-only call (using call processing API)
   */
  async getTranscriptionStatus(
    callDetailsId: string
  ): Promise<ProcessingStatusResponse> {
    try {
      this.logger.log(
        `Getting transcription status for call: ${callDetailsId}`
      );

      const response = await this.axiosInstance.get<{
        success: boolean;
        data: {
          callId: string;
          status: number; // 0=pending, 1=completed, 2=failed
          transcription?: any;
          analytics?: any;
          customOptions?: any;
          createdAt?: string;
          updatedAt?: string;
        };
        message: string;
      }>(`/api/v1/call-processing/status/${callDetailsId}`);

      const data = response.data.data;

      // Check if transcription exists - if it does, treat as completed even if status is 0
      const hasTranscription =
        data.transcription &&
        (Array.isArray(data.transcription)
          ? data.transcription.length > 0
          : true);

      // Convert status number to processingStatus string for consistency
      // If transcription exists, treat as completed regardless of status number
      const processingStatus = hasTranscription
        ? "completed"
        : data.status === 1
          ? "completed"
          : data.status === 2
            ? "failed"
            : "processing";

      // If transcription exists but status is 0, log a warning
      if (hasTranscription && data.status === 0) {
        this.logger.warn(
          `⚠️ Transcription exists for ${callDetailsId} but status is 0. Treating as completed.`
        );
      }

      // Filter transcription to only return Merged Transcript
      let filteredTranscription = data.transcription;
      if (Array.isArray(data.transcription)) {
        const mergedTranscript = data.transcription.find(
          (t: any) => t.model === "Merged Transcript"
        );
        if (mergedTranscript) {
          filteredTranscription = [mergedTranscript];
          this.logger.log(
            `✅ Filtered transcription to only Merged Transcript (was ${data.transcription.length} transcripts)`
          );
        } else {
          this.logger.warn(
            `⚠️ No Merged Transcript found in ${data.transcription.length} transcripts`
          );
        }
      }

      this.logger.log(
        `Transcription status for ${callDetailsId}: status=${data.status}, processingStatus=${processingStatus}, hasTranscription=${hasTranscription}`
      );

      return {
        callId: data.callId,
        status: hasTranscription ? 1 : data.status, // Return 1 if transcription exists
        processingStatus: processingStatus,
        transcription: filteredTranscription, // Only merged transcript
        analytics: data.analytics,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    } catch (error: any) {
      // Special handling for known Callinsights service bugs
      if (error.response?.status === 400 && error.response?.data?.message) {
        const errorMessage = error.response.data.message;

        // Known bug in Callinsights: formatTranscriptionsForFrontend undefined
        // This happens when transcription is still being processed
        if (errorMessage.includes('formatTranscriptionsForFrontend')) {
          this.logger.warn(
            `⚠️ Callinsights service internal error (transcription likely still processing): ${callDetailsId}`
          );

          // Return "processing" status instead of throwing error
          return {
            callId: callDetailsId,
            status: 0,
            processingStatus: 'processing',
            error: 'Transcription still being processed by Callinsights service',
          };
        }
      }

      this.logger.error(
        `Error getting transcription status: ${error.message}`,
        error.stack
      );

      if (error.response) {
        // Log the full response for debugging
        this.logger.error(
          `Callinsights API response data: ${JSON.stringify(error.response.data)}`
        );

        if (error.response.status === 404) {
          throw new Error("Processing record not found");
        }

        // Extract error message more safely
        const errorMsg =
          error.response.data?.message ||
          error.response.data?.error ||
          JSON.stringify(error.response.data) ||
          error.response.statusText;

        throw new Error(
          `Callinsights API error: ${error.response.status} - ${errorMsg}`
        );
      }

      if (error.request) {
        throw new Error(
          "Callinsights API is not reachable. Please check the API URL and network connectivity."
        );
      }

      throw new Error(
        `Failed to get transcription status: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
