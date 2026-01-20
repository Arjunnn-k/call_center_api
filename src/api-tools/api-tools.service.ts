import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import axios, { AxiosInstance } from 'axios';
import { ApiTool, ApiToolDocument } from '../entities/api-tool.entity';
import { Call, CallDocument } from '../entities/call.entity';
import { CreateApiToolDto } from './dto/create-api-tool.dto';
import { UpdateApiToolDto } from './dto/update-api-tool.dto';
import { TemplateRenderer } from './utils/template-renderer';
import { JsonPathExtractor } from './utils/jsonpath-extractor';
import { LlmFieldExtractorService } from './llm-field-extractor.service';

@Injectable()
export class ApiToolsService {
  private readonly logger = new Logger(ApiToolsService.name);
  private readonly axiosInstance: AxiosInstance;

  constructor(
    @InjectModel(ApiTool.name) private apiToolModel: Model<ApiToolDocument>,
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    private llmFieldExtractorService: LlmFieldExtractorService,
  ) {
    this.axiosInstance = axios.create({
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  /**
   * Create a new API tool
   */
  async create(createApiToolDto: CreateApiToolDto): Promise<ApiTool> {
    this.logger.log(`Creating new API tool: ${createApiToolDto.name}`);

    // Validate URL
    this.validateUrl(createApiToolDto.request.urlTemplate);

    const apiTool = new this.apiToolModel(createApiToolDto);
    return apiTool.save();
  }

  /**
   * Find all API tools (optionally filtered by brand and trigger)
   */
  async findAll(filters?: {
    brand?: string;
    trigger?: 'call.start' | 'call.end';
    isActive?: boolean;
  }): Promise<ApiTool[]> {
    const query: any = {};

    if (filters?.brand) {
      query.brand = new Types.ObjectId(filters.brand);
    }

    if (filters?.trigger) {
      query.trigger = filters.trigger;
    }

    if (filters?.isActive !== undefined) {
      query.isActive = filters.isActive;
    }

    return this.apiToolModel.find(query).populate('brand').exec();
  }

  /**
   * Find one API tool by ID
   */
  async findOne(id: string): Promise<ApiTool> {
    const apiTool = await this.apiToolModel.findById(id).populate('brand').exec();

    if (!apiTool) {
      throw new NotFoundException(`API tool with ID ${id} not found`);
    }

    return apiTool;
  }

  /**
   * Update an API tool
   */
  async update(id: string, updateApiToolDto: UpdateApiToolDto): Promise<ApiTool> {
    this.logger.log(`Updating API tool: ${id}`);

    // Validate URL if provided
    if (updateApiToolDto.request?.urlTemplate) {
      this.validateUrl(updateApiToolDto.request.urlTemplate);
    }

    const apiTool = await this.apiToolModel
      .findByIdAndUpdate(id, updateApiToolDto, { new: true })
      .populate('brand')
      .exec();

    if (!apiTool) {
      throw new NotFoundException(`API tool with ID ${id} not found`);
    }

    return apiTool;
  }

  /**
   * Delete an API tool
   */
  async remove(id: string): Promise<void> {
    this.logger.log(`Deleting API tool: ${id}`);

    const result = await this.apiToolModel.findByIdAndDelete(id).exec();

    if (!result) {
      throw new NotFoundException(`API tool with ID ${id} not found`);
    }
  }

  /**
   * Execute API tools for a specific trigger point in the call lifecycle
   * This is the main hook function called after transcription completes
   * Now only executes tools that were selected for this specific call
   */
  async executeToolsForTrigger(
    callId: string,
    trigger: 'call.start' | 'call.end',
  ): Promise<void> {
    this.logger.log(`Executing API tools for call ${callId} at trigger: ${trigger}`);

    try {
      // Fetch the call with populated relations including apiTools
      const call = await this.callModel
        .findById(callId)
        .populate('contact')
        .populate('brand')
        .populate('agent')
        .populate('apiTools')
        .exec();

      if (!call) {
        this.logger.error(`Call ${callId} not found`);
        return;
      }

      // Check if this call has specific API tools selected
      if (!call.apiTools || call.apiTools.length === 0) {
        this.logger.log(`No API tools selected for call ${callId}`);
        return;
      }

      // Filter tools that match the current trigger and are active
      const tools = (call.apiTools as any[]).filter(
        (tool) => tool.isActive && tool.trigger === trigger,
      );

      if (tools.length === 0) {
        this.logger.log(`No active API tools for trigger: ${trigger} in this call`);
        return;
      }

      this.logger.log(`Found ${tools.length} API tool(s) to execute for this call`);

      // Execute all tools in parallel
      const executions = tools.map((tool) =>
        this.executeTool(tool, call).catch((error) => {
          this.logger.error(
            `Failed to execute tool ${tool.name} for call ${callId}: ${error.message}`,
            error.stack,
          );
        }),
      );

      await Promise.all(executions);
      this.logger.log(`Completed executing API tools for call ${callId}`);
    } catch (error) {
      this.logger.error(
        `Error executing tools for call ${callId}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Execute a single API tool for a call
   */
  private async executeTool(tool: ApiToolDocument, call: CallDocument): Promise<void> {
    const startTime = Date.now();
    this.logger.log(`Executing tool: ${tool.name} for call ${call._id}`);

    try {
      // Step 1: Build call context
      const callContext = this.buildCallContext(call);

      // Step 2: Extract fields from transcript using LLM
      // Extract ALL fields from responseMapping to send in request body
      let llmExtractedFields: any = {};
      const fieldsToExtractSet = new Set<string>();

      // Extract field names from URL template (in case responseMapping fields are used there)
      if (tool.request.urlTemplate) {
        const urlFields =
          this.llmFieldExtractorService.extractFieldNamesFromTemplate(
            tool.request.urlTemplate,
          );
        urlFields.forEach((field) => fieldsToExtractSet.add(field));
      }

      // Extract field names from headers (in case responseMapping fields are used there)
      if (tool.request.headers) {
        const headerFields =
          this.llmFieldExtractorService.extractFieldNamesFromObject(
            tool.request.headers,
          );
        headerFields.forEach((field) => fieldsToExtractSet.add(field));
      }

      // Extract ALL fields from responseMapping - these will be sent in the request body
      if (tool.responseMapping && Object.keys(tool.responseMapping).length > 0) {
        Object.keys(tool.responseMapping).forEach((field) =>
          fieldsToExtractSet.add(field),
        );
      }

      const fieldsToExtract = Array.from(fieldsToExtractSet);

      if (fieldsToExtract.length > 0) {
        this.logger.log(
          `Extracting ${fieldsToExtract.length} field(s) from transcript before request: ${fieldsToExtract.join(', ')}`,
        );

        // Get transcript text
        const transcript = this.getTranscriptText(call);
        const phoneNumber = (call.contact as any)?.phone || 'unknown';

        llmExtractedFields = await this.llmFieldExtractorService.extractFields(
          transcript,
          fieldsToExtract,
          phoneNumber,
          {
            callDuration: call.duration,
            contactName: (call.contact as any)?.name,
            callSummary: call.analytics?.summary,
          },
        );

        this.logger.log(`LLM extracted fields (before request):`, llmExtractedFields);
      }

      // Step 3: Merge contexts (LLM extracted fields take precedence)
      const fullContext = {
        ...callContext,
        ...llmExtractedFields,
      };

      // Step 4: Render URL template
      const url = TemplateRenderer.render(tool.request.urlTemplate, fullContext);
      this.logger.log(`Rendered URL: ${url}`);

      // Step 5: Render headers
      let headers: Record<string, string> = {};
      if (tool.request.headers) {
        const renderedHeaders = TemplateRenderer.renderObject(tool.request.headers, fullContext);
        // Filter out Mongoose internal properties and ensure all values are strings
        headers = Object.entries(renderedHeaders || {})
          .filter(([key]) => !key.startsWith('$__')) // Remove Mongoose internal properties
          .reduce((acc, [key, value]) => {
            if (value !== null && value !== undefined) {
              acc[key] = String(value);
            }
            return acc;
          }, {} as Record<string, string>);
      }

      // Step 6: Auto-generate request body from extracted fields
      // Build body with callRoomName and all extracted fields from responseMapping
      let body: any = undefined;

      // Always include callRoomName for the receiver to identify the call
      body = {
        callRoomName: fullContext.callRoomName || fullContext.room || '',
      };

      // Add all extracted fields from responseMapping
      if (tool.responseMapping && Object.keys(tool.responseMapping).length > 0) {
        // Add all extracted fields to the body
        Object.keys(tool.responseMapping).forEach((key) => {
          if (llmExtractedFields[key] !== undefined && llmExtractedFields[key] !== null) {
            body[key] = llmExtractedFields[key];
          }
        });

        this.logger.log(`Auto-generated request body from extracted fields:`, JSON.stringify(body, null, 2));
      } else {
        this.logger.log(`Request body (callRoomName only, no responseMapping):`, JSON.stringify(body, null, 2));
      }

      // Add call URL if requested
      if (tool.includeCallUrl && fullContext.s3Url) {
        body.call_url = fullContext.s3Url;
        this.logger.log(`Including call recording URL: ${fullContext.s3Url}`);
      }

      // Add transcript if requested
      if (tool.includeTranscript) {
        body.transcript = fullContext.transcript || '';
        this.logger.log(`Including transcript (${fullContext.transcript?.length || 0} characters)`);
      }
      
      // Log available context keys for debugging
      this.logger.debug(`Available context keys: ${Object.keys(fullContext).join(', ')}`);

      // Generate and log curl command for debugging
      const curlCommand = this.generateCurlCommand(
        tool.request.method,
        url,
        headers,
        body,
      );
      this.logger.log(`📋 Equivalent cURL command:\n${curlCommand}`);

      // Step 7: Make HTTP request
      const response = await this.axiosInstance.request({
        method: tool.request.method,
        url: url,
        headers: headers,
        data: body,
        timeout: tool.timeout || 30000,
      });

      const executionTime = Date.now() - startTime;
      this.logger.log(
        `Tool ${tool.name} executed successfully in ${executionTime}ms - Status: ${response.status}`,
      );

      // Step 8: Skip response extraction
      // Note: responseMapping is now used to define fields to extract from transcript (sent in request body)
      // The response from external APIs is not parsed - data is stored when received via receive-response endpoint
      let extractedVariables: any = {};
      
      // Only extract from response if explicitly needed (not for our own receive-response endpoint)
      // For now, we skip this since responseMapping is used for transcript extraction, not response extraction

      // Step 9: Store extracted variables and LLM fields in call.metadata
      await this.storeVariablesInCall(call._id as string, {
        toolName: tool.name,
        toolId: String(tool._id),
        trigger: tool.trigger,
        executedAt: new Date(),
        executionTimeMs: executionTime,
        llmExtractedFields,
        apiResponseVariables: extractedVariables,
        apiResponse: {
          status: response.status,
          statusText: response.statusText,
          data: response.data,
        },
      });
    } catch (error) {
      const executionTime = Date.now() - startTime;
      this.logger.error(
        `Tool ${tool.name} failed after ${executionTime}ms: ${error.message}`,
        error.stack,
      );

      // Store error in call metadata
      await this.storeVariablesInCall(call._id as string, {
        toolName: tool.name,
        toolId: String(tool._id),
        trigger: tool.trigger,
        executedAt: new Date(),
        executionTimeMs: executionTime,
        error: error.message,
        errorStack: error.stack,
      });

      throw error;
    }
  }

  /**
   * Build call context object with all available variables
   */
  private buildCallContext(call: CallDocument): Record<string, any> {
    const contact = call.contact as any;
    const brand = call.brand as any;
    const agent = call.agent as any;

    return {
      // Call fields
      callId: call._id?.toString(),
      phoneNumber: contact?.phone || '',
      lead_id: contact?.phone || '',
      callerPhone: contact?.phone || '',
      agentId: agent?._id?.toString() || '',
      brandId: brand?._id?.toString() || '',
      status: call.status,
      duration: call.duration || 0,
      recordingUrl: call.recordingUrl || '',
      s3Url: call.s3Url || '',
      room: call.room || '',
      callType: call.type || '',

      // Contact fields (nested)
      'contact.id': contact?._id?.toString() || '',
      'contact.name': contact?.name || '',
      'contact.phone': contact?.phone || '',
      'contact.email': contact?.email || '',

      // Brand fields (nested)
      'brand.id': brand?._id?.toString() || '',
      'brand.name': brand?.name || '',

      // Agent fields (nested)
      'agent.id': agent?._id?.toString() || '',
      'agent.name': agent?.name || '',
      'agent.email': agent?.email || '',

      // Analytics fields
      'analytics.summary': call.analytics?.summary || '',
      'analytics.sentiment': call.analytics?.sentiment || '',
      'analytics.satisfactionScore': call.analytics?.satisfactionScore || 0,

      // Transcript
      transcript: this.getTranscriptText(call),

      // Outcome
      'outcome.result': call.outcome?.result || '',
      'outcome.followUpDate': call.outcome?.followUpDate?.toISOString() || '',

      // Room name for API tool responses (available as both 'room' and 'callRoomName')
      callRoomName: call.room || '',
    };
  }

  /**
   * Get transcript text from call
   */
  private getTranscriptText(call: CallDocument): string {
    // Prefer transcription from templateProcessing (callinsights)
    if (call.templateProcessing?.transcription) {
      const transcription = call.templateProcessing.transcription;
      
      // Handle array format (from callinsights)
      if (Array.isArray(transcription)) {
        // Find merged transcript or use first available
        const mergedTranscript = transcription.find(
          (t: any) => t.model === "Merged Transcript"
        ) || transcription[0];
        
        if (mergedTranscript?.transcript) {
          // If transcript is a string, use it directly
          if (typeof mergedTranscript.transcript === "string") {
            return mergedTranscript.transcript;
          }
          // If it's an array of objects, convert to text
          if (Array.isArray(mergedTranscript.transcript)) {
            return mergedTranscript.transcript
              .map((segment: any) => {
                if (typeof segment === "string") return segment;
                if (segment.text) return segment.text;
                if (segment.message) return segment.message;
                return JSON.stringify(segment);
              })
              .join(" ");
          }
          // If it's an object, try to extract text
          if (typeof mergedTranscript.transcript === "object") {
            return JSON.stringify(mergedTranscript.transcript);
          }
        }
      } else if (typeof transcription === "string") {
        return transcription;
      }
    }

    // Fall back to detailed transcription from ElevenLabs
    if (call.detailedTranscription?.fullText) {
      return call.detailedTranscription.fullText;
    }

    // Fall back to conversation array
    if (call.conversation && call.conversation.length > 0) {
      return call.conversation
        .map((msg) => {
          const speaker = msg.speaker === 'agent' ? 'Agent' : 'Customer';
          return `${speaker}: ${msg.message}`;
        })
        .join('\n');
    }

    // Fall back to transcript array
    if (call.transcript && call.transcript.length > 0) {
      return call.transcript.join('\n');
    }

    return '';
  }

  /**
   * Store extracted variables in call.metadata
   */
  private async storeVariablesInCall(
    callId: string,
    data: Record<string, any>,
  ): Promise<void> {
    try {
      const call = await this.callModel.findById(callId);
      if (!call) return;

      // Initialize metadata if it doesn't exist
      if (!call.metadata) {
        call.metadata = {} as any;
      }

      // Initialize apiTools array in metadata
      if (!(call.metadata as any).apiTools) {
        (call.metadata as any).apiTools = [];
      }

      // Add this execution to the apiTools array
      (call.metadata as any).apiTools.push(data);

      // Use updateOne to avoid validation issues with required fields
      await this.callModel.updateOne(
        { _id: callId },
        { $set: { metadata: call.metadata } },
      );
      this.logger.log(`Stored API tool execution data in call ${callId} metadata`);
    } catch (error) {
      this.logger.error(
        `Failed to store variables in call ${callId}: ${error.message}`,
      );
    }
  }

  /**
   * Validate URL to ensure it's safe
   */
  private validateUrl(urlTemplate: string): void {
    // Remove template variables for validation
    const urlWithoutTemplates = urlTemplate.replace(/\{\{[^}]+\}\}/g, 'test');

    try {
      const url = new URL(urlWithoutTemplates);

      // Only allow HTTPS (or HTTP for localhost in development)
      if (url.protocol !== 'https:' && !url.hostname.includes('localhost')) {
        throw new Error('Only HTTPS URLs are allowed (except localhost)');
      }
    } catch (error) {
      throw new Error(`Invalid URL template: ${error.message}`);
    }
  }

  /**
   * Generate a cURL command string from request parameters
   * Useful for debugging and testing
   */
  private generateCurlCommand(
    method: string,
    url: string,
    headers: Record<string, string>,
    body?: any,
  ): string {
    let curl = `curl -X ${method.toUpperCase()}`;

    // Add URL
    curl += ` "${url}"`;

    // Filter out Mongoose internal properties from headers
    const cleanHeaders = Object.entries(headers || {})
      .filter(([key]) => !key.startsWith('$__'))
      .filter(([_, value]) => value !== null && value !== undefined);

    // Add headers
    if (cleanHeaders.length > 0) {
      for (const [key, value] of cleanHeaders) {
        // Escape quotes in header values
        const escapedValue = String(value).replace(/"/g, '\\"');
        curl += ` \\\n  -H "${key}: ${escapedValue}"`;
      }
    } else {
      // Default Content-Type if no headers
      curl += ` \\\n  -H "Content-Type: application/json"`;
    }

    // Add body if present
    if (body !== undefined && body !== null) {
      const bodyString = typeof body === 'string' ? body : JSON.stringify(body);
      // Escape special characters for shell
      const escapedBody = bodyString
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\$/g, '\\$')
        .replace(/`/g, '\\`');
      curl += ` \\\n  -d "${escapedBody}"`;
    }

    return curl;
  }

  /**
   * Receive API tool response from external API
   * This is called by external APIs to send back response data
   * @param callRoomName - Room name to identify the call
   * @param data - Response data from the external API
   * @param source - Optional identifier for which API tool sent this
   */
  async receiveApiToolResponse(
    callRoomName: string,
    data: Record<string, any>,
    source?: string,
  ): Promise<{ callId: string }> {
    this.logger.log(
      `Receiving API tool response for room: ${callRoomName}, source: ${source || 'unknown'}`,
    );

    if (!callRoomName || callRoomName.trim() === '') {
      this.logger.error(`Invalid callRoomName provided: ${callRoomName}`);
      throw new BadRequestException('callRoomName is required and cannot be empty');
    }

    // Find call by room name
    const call = await this.callModel.findOne({ room: callRoomName }).exec();

    if (!call) {
      this.logger.error(`Call not found for room: ${callRoomName}`);
      // Try to find by callId if room name doesn't work
      if (callRoomName.match(/^[0-9a-fA-F]{24}$/)) {
        const callById = await this.callModel.findById(callRoomName).exec();
        if (callById) {
          this.logger.log(`Found call by ID instead of room name: ${callRoomName}`);
          // Use the found call
          const callId = (callById._id as any).toString();
          await this.updateCallWithApiToolResponse(callId, data || {}, source);
          return { callId };
        }
      }
      throw new NotFoundException(`Call not found for room: ${callRoomName}`);
    }

    const callId = (call._id as any).toString();
    await this.updateCallWithApiToolResponse(callId, data || {}, source);

    this.logger.log(
      `✅ Stored API tool response and analytics for call ${callId} (room: ${callRoomName})`,
    );

    return { callId };
  }

  /**
   * Update call with API tool response data
   * Stores in both responseApiTools array and call analytics
   */
  private async updateCallWithApiToolResponse(
    callId: string,
    data: Record<string, any>,
    source?: string,
  ): Promise<void> {
    // Get existing call to merge analytics
    const call = await this.callModel.findById(callId).exec();
    if (!call) {
      this.logger.error(`Call ${callId} not found for updating analytics`);
      return;
    }

    // Prepare analytics fields structure
    const analyticsFields = Object.entries(data)
      .filter(([key]) => key !== 'callRoomName') // Exclude callRoomName from analytics
      .map(([name, response]) => ({
        name,
        details: `Extracted from API tool response${source ? ` (${source})` : ''}`,
        response: response,
      }));

    // Get existing analytics fields and merge
    const existingFields = call.analytics?.fields || [];
    const mergedFields = [...existingFields, ...analyticsFields];

    // Update call with both responseApiTools and analytics
    // Replace responseApiTools array instead of pushing (to avoid duplicates)
    await this.callModel.updateOne(
      { _id: callId },
      {
        $set: {
          responseApiTools: [
            {
              receivedAt: new Date(),
              data: data,
              source: source,
            },
          ],
          'analytics.status': 'completed',
          'analytics.analyzedAt': new Date(),
          'analytics.fields': mergedFields,
        },
      },
    );

    this.logger.log(
      `✅ Updated call ${callId} analytics with ${analyticsFields.length} field(s) from API tool response`,
    );
  }
}
