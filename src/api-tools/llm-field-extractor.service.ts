import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface FieldExtractionResult {
  [fieldName: string]: any;
}

@Injectable()
export class LlmFieldExtractorService {
  private readonly logger = new Logger(LlmFieldExtractorService.name);
  private readonly openai: OpenAI;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      this.logger.warn('OPENAI_API_KEY not configured');
    }

    this.openai = new OpenAI({
      apiKey: apiKey,
    });
  }

  /**
   * Extract specific fields from a transcript using ChatGPT
   * @param transcript - Full call transcript
   * @param fields - Array of field names to extract (e.g., ["interested", "callback_date", "budget"])
   * @param phoneNumber - Phone number to use as lead_id
   * @param additionalContext - Optional context about the call
   * @returns Extracted field values
   */
  async extractFields(
    transcript: string,
    fields: string[],
    phoneNumber: string,
    additionalContext?: {
      callDuration?: number;
      contactName?: string;
      callSummary?: string;
    },
  ): Promise<FieldExtractionResult> {
    try {
      this.logger.log(`Extracting fields from transcript: ${fields.join(', ')}`);

      if (!transcript || transcript.trim() === '') {
        this.logger.warn('Empty transcript provided, returning default values');
        return this.getDefaultValues(fields, phoneNumber);
      }

      const prompt = this.buildExtractionPrompt(
        transcript,
        fields,
        phoneNumber,
        additionalContext,
      );

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: `You are an expert data extraction assistant. Extract specific information from call transcripts accurately and return ONLY valid JSON.`,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1, // Very low temperature for consistent extraction
      });

      const responseContent = completion.choices[0].message.content;
      this.logger.log('LLM field extraction completed');

      if (!responseContent) {
        throw new Error('No response content from OpenAI');
      }

      // Parse the JSON response
      const extracted = JSON.parse(responseContent);

      // Always include phoneNumber as lead_id
      return {
        lead_id: phoneNumber,
        phoneNumber: phoneNumber,
        ...extracted,
      };
    } catch (error) {
      this.logger.error(`Field extraction failed: ${error.message}`, error.stack);
      // Return default values on error
      return this.getDefaultValues(fields, phoneNumber);
    }
  }

  /**
   * Build the extraction prompt for ChatGPT
   */
  private buildExtractionPrompt(
    transcript: string,
    fields: string[],
    phoneNumber: string,
    additionalContext?: {
      callDuration?: number;
      contactName?: string;
      callSummary?: string;
    },
  ): string {
    const fieldDescriptions = this.getFieldDescriptions(fields);

    return `Extract the following information from this call transcript.

Call Context:
${additionalContext?.contactName ? `- Customer Name: ${additionalContext.contactName}` : ''}
- Phone Number: ${phoneNumber}
${additionalContext?.callDuration ? `- Call Duration: ${Math.floor(additionalContext.callDuration / 60)}m ${additionalContext.callDuration % 60}s` : ''}
${additionalContext?.callSummary ? `- Call Summary: ${additionalContext.callSummary}` : ''}

Call Transcript:
${transcript}

Fields to Extract:
${fieldDescriptions}

Instructions:
1. Analyze the transcript carefully and extract the requested information
2. If a field cannot be determined from the transcript, set it to null
3. For boolean fields (like "interested"), infer from the conversation context
4. For date fields, use ISO 8601 format (YYYY-MM-DD)
5. Be precise and only extract information that is explicitly mentioned or clearly implied
6. Always include the phone number as "lead_id": "${phoneNumber}"

Return a JSON object with the extracted fields. Example structure:
{
  "lead_id": "${phoneNumber}",
  "phoneNumber": "${phoneNumber}",
  ${fields.map((f) => `"${f}": <extracted_value>`).join(',\n  ')}
}

Respond ONLY with the JSON object, no additional text.`;
  }

  /**
   * Get field descriptions based on common field names
   */
  private getFieldDescriptions(fields: string[]): string {
    const descriptions: string[] = [];

    for (const field of fields) {
      const lower = field.toLowerCase();
      let description = `- ${field}`;

      // Add smart descriptions based on field name
      if (lower.includes('interested') || lower.includes('interest')) {
        description += ': (boolean) Is the customer interested in the product/service?';
      } else if (lower.includes('callback') || lower.includes('follow')) {
        description += ': (string/date) Preferred callback or follow-up date';
      } else if (lower.includes('budget') || lower.includes('price')) {
        description += ': (number/string) Budget or price discussed';
      } else if (lower.includes('email')) {
        description += ': (string) Email address mentioned';
      } else if (lower.includes('name')) {
        description += ': (string) Name mentioned';
      } else if (lower.includes('issue') || lower.includes('problem')) {
        description += ': (string) Main issue or problem discussed';
      } else if (lower.includes('resolution') || lower.includes('outcome')) {
        description += ': (string) Call outcome or resolution';
      } else if (lower.includes('sentiment')) {
        description += ': (string) Customer sentiment (positive/neutral/negative)';
      } else if (lower.includes('product') || lower.includes('service')) {
        description += ': (string) Product or service discussed';
      } else if (lower.includes('quantity') || lower.includes('count')) {
        description += ': (number) Quantity or count mentioned';
      } else {
        description += ': (any) Extract this field value from the conversation';
      }

      descriptions.push(description);
    }

    return descriptions.join('\n');
  }

  /**
   * Get default values when extraction fails
   */
  private getDefaultValues(
    fields: string[],
    phoneNumber: string,
  ): FieldExtractionResult {
    const defaults: FieldExtractionResult = {
      lead_id: phoneNumber,
      phoneNumber: phoneNumber,
    };

    for (const field of fields) {
      defaults[field] = null;
    }

    return defaults;
  }

  /**
   * Extract fields from bodyTemplate and determine what needs to be extracted
   */
  extractFieldNamesFromTemplate(bodyTemplate: any): string[] {
    const fields = new Set<string>();
    const visited = new WeakSet();
    let depth = 0;
    const MAX_DEPTH = 10;

    const extractFromValue = (value: any) => {
      // Prevent infinite recursion
      if (depth > MAX_DEPTH) {
        return;
      }

      if (value === null || value === undefined) {
        return;
      }

      // Detect circular references
      if (typeof value === 'object') {
        if (visited.has(value)) {
          return; // Circular reference detected, skip
        }
        visited.add(value);
      }

      if (typeof value === 'string') {
        // Match {{fieldName}} patterns
        const matches = value.matchAll(/\{\{([^}]+)\}\}/g);
        for (const match of matches) {
          const fieldName = match[1].trim();
          // Skip common system fields
          if (
            !fieldName.startsWith('call.') &&
            !fieldName.startsWith('contact.') &&
            !fieldName.startsWith('brand.') &&
            !fieldName.startsWith('agent.') &&
            !fieldName.startsWith('analytics.') &&
            !fieldName.startsWith('outcome.') &&
            fieldName !== 'phoneNumber' &&
            fieldName !== 'lead_id' &&
            fieldName !== 'transcript'
          ) {
            fields.add(fieldName);
          }
        }
      } else if (Array.isArray(value)) {
        depth++;
        value.forEach((item) => {
          extractFromValue(item);
        });
        depth--;
      } else if (typeof value === 'object' && value !== null) {
        depth++;
        Object.values(value).forEach((val) => {
          extractFromValue(val);
        });
        depth--;
        // Remove from visited set when done processing this object
        if (typeof value === 'object') {
          visited.delete(value);
        }
      }
    };

    extractFromValue(bodyTemplate);
    return Array.from(fields);
  }

  /**
   * Extract field names from an object (for headers, etc.)
   */
  extractFieldNamesFromObject(obj: any): string[] {
    return this.extractFieldNamesFromTemplate(obj);
  }

  /**
   * Extract specific fields from API response using LLM
   * @param responseData - API response data (as string or JSON)
   * @param fieldDescriptions - Array of fields with descriptions
   * @returns Extracted field values
   */
  async extractFieldsFromResponse(
    responseData: string,
    fieldDescriptions: Array<{ name: string; description: string }>,
  ): Promise<FieldExtractionResult> {
    try {
      if (!responseData || responseData.trim() === '') {
        this.logger.warn('Empty response data provided');
        return {};
      }

      if (fieldDescriptions.length === 0) {
        this.logger.log('No fields to extract from response');
        return {};
      }

      this.logger.log(
        `Extracting ${fieldDescriptions.length} field(s) from API response using LLM`,
      );

      const prompt = this.buildResponseExtractionPrompt(
        responseData,
        fieldDescriptions,
      );

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: `You are an expert data extraction assistant. Extract specific information from API responses accurately and return ONLY valid JSON.`,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      });

      const responseContent = completion.choices[0].message.content;

      if (!responseContent) {
        throw new Error('No response content from OpenAI');
      }

      const extracted = JSON.parse(responseContent);
      this.logger.log('LLM response field extraction completed:', extracted);

      return extracted;
    } catch (error) {
      this.logger.error(
        `Response field extraction failed: ${error.message}`,
        error.stack,
      );
      return {};
    }
  }

  /**
   * Build the extraction prompt for API responses
   */
  private buildResponseExtractionPrompt(
    responseData: string,
    fieldDescriptions: Array<{ name: string; description: string }>,
  ): string {
    const fieldList = fieldDescriptions
      .map((f) => `- ${f.name}: ${f.description}`)
      .join('\n');

    return `Extract the following information from this API response.

API Response Data:
${responseData}

Fields to Extract:
${fieldList}

Instructions:
1. Analyze the response data carefully and extract the requested information
2. If a field cannot be determined from the response, set it to null
3. Use the field descriptions to understand what to extract
4. Be precise and only extract information that is present in the response
5. Preserve data types when possible (numbers as numbers, booleans as booleans, etc.)

Return a JSON object with the extracted fields. Example structure:
{
  ${fieldDescriptions.map((f) => `"${f.name}": <extracted_value>`).join(',\n  ')}
}

Respond ONLY with the JSON object, no additional text.`;
  }
}
