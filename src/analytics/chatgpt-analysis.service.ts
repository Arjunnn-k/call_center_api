import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface CallAnalysisResult {
  satisfactionScore: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  summary: string;
  keyPoints: string[];
  issues: string[];
  recommendations: string[];
  rawResponse: any;
}

@Injectable()
export class ChatGPTAnalysisService {
  private readonly logger = new Logger(ChatGPTAnalysisService.name);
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
   * Analyze call transcript using ChatGPT
   */
  async analyzeCall(
    transcriptWithTimestamps: string,
    callDuration: number,
    contactInfo?: { name?: string; phone?: string },
  ): Promise<CallAnalysisResult> {
    try {
      this.logger.log('Starting call analysis with ChatGPT');

      const prompt = this.buildAnalysisPrompt(
        transcriptWithTimestamps,
        callDuration,
        contactInfo,
      );

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview', // or 'gpt-4', 'gpt-3.5-turbo' depending on your needs
        messages: [
          {
            role: 'system',
            content: `You are an expert call quality analyst. Analyze customer service calls and provide detailed insights. Always respond with valid JSON only, no additional text.`,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3, // Lower temperature for more consistent analysis
      });

      const responseContent = completion.choices[0].message.content;
      this.logger.log('ChatGPT analysis completed');

      if (!responseContent) {
        throw new Error('No response content from ChatGPT');
      }

      // Parse the JSON response
      const analysis = JSON.parse(responseContent);

      return {
        satisfactionScore: this.normalizeSatisfactionScore(analysis.satisfactionScore),
        sentiment: this.normalizeSentiment(analysis.sentiment),
        summary: analysis.summary || 'No summary available',
        keyPoints: Array.isArray(analysis.keyPoints) ? analysis.keyPoints : [],
        issues: Array.isArray(analysis.issues) ? analysis.issues : [],
        recommendations: Array.isArray(analysis.recommendations)
          ? analysis.recommendations
          : [],
        rawResponse: completion,
      };
    } catch (error) {
      this.logger.error(`ChatGPT analysis failed: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Build the analysis prompt
   */
  private buildAnalysisPrompt(
    transcript: string,
    duration: number,
    contactInfo?: { name?: string; phone?: string },
  ): string {
    const durationMinutes = Math.floor(duration / 60);
    const durationSeconds = duration % 60;

    return `Analyze the following customer service call and provide a comprehensive evaluation.

Call Details:
- Duration: ${durationMinutes}m ${durationSeconds}s
${contactInfo?.name ? `- Customer Name: ${contactInfo.name}` : ''}
${contactInfo?.phone ? `- Phone: ${contactInfo.phone}` : ''}

Call Transcript with Timestamps and Speaker Diarization:
${transcript}

Please analyze this call and provide a JSON response with the following structure:
{
  "satisfactionScore": <number 0-100>,
  "sentiment": "<positive|neutral|negative>",
  "summary": "<brief 2-3 sentence summary of the call>",
  "keyPoints": [
    "<important point 1>",
    "<important point 2>",
    ...
  ],
  "issues": [
    "<issue or concern identified>",
    ...
  ],
  "recommendations": [
    "<actionable recommendation 1>",
    "<actionable recommendation 2>",
    ...
  ]
}

Evaluation Criteria:
1. **Satisfaction Score (0-100)**: Rate overall customer satisfaction based on:
   - Customer tone and engagement throughout the call
   - Resolution of customer's needs or concerns
   - Professionalism and effectiveness of the agent
   - Customer's explicit or implicit satisfaction indicators

2. **Sentiment**: Classify the overall call sentiment as:
   - positive: Customer was satisfied, happy, or problem was well resolved
   - neutral: Routine call with no strong emotions either way
   - negative: Customer was frustrated, dissatisfied, or issue unresolved

3. **Summary**: Provide a concise overview of what the call was about and the outcome

4. **Key Points**: List 3-5 most important topics or moments from the conversation

5. **Issues**: Identify any problems, concerns, or pain points mentioned by the customer or evident in the call

6. **Recommendations**: Suggest actionable next steps or improvements based on the call

Respond ONLY with the JSON object, no additional text.`;
  }

  /**
   * Normalize satisfaction score to 0-100 range
   */
  private normalizeSatisfactionScore(score: any): number {
    const numScore = typeof score === 'number' ? score : parseFloat(score);
    if (isNaN(numScore)) return 50; // Default middle value
    return Math.max(0, Math.min(100, Math.round(numScore)));
  }

  /**
   * Normalize sentiment value
   */
  private normalizeSentiment(sentiment: any): 'positive' | 'neutral' | 'negative' {
    const normalizedSentiment = String(sentiment).toLowerCase().trim();
    if (normalizedSentiment === 'positive') return 'positive';
    if (normalizedSentiment === 'negative') return 'negative';
    return 'neutral';
  }

  /**
   * Analyze multiple calls in batch
   */
  async analyzeCallsBatch(
    calls: Array<{
      transcript: string;
      duration: number;
      contactInfo?: { name?: string; phone?: string };
    }>,
  ): Promise<(CallAnalysisResult | null)[]> {
    const results: (CallAnalysisResult | null)[] = [];

    for (const call of calls) {
      try {
        const result = await this.analyzeCall(
          call.transcript,
          call.duration,
          call.contactInfo,
        );
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to analyze call: ${error.message}`);
        results.push(null);
      }
    }

    return results;
  }
}
