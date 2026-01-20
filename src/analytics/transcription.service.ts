import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly elevenLabsClient: ElevenLabsClient;
  private readonly s3Client: S3Client;
  private readonly awsRegion: string;
  private readonly awsBucket: string;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('ELEVENLABS_API_KEY');
    if (!apiKey) {
      this.logger.warn('ELEVENLABS_API_KEY not configured');
    }

    this.elevenLabsClient = new ElevenLabsClient({
      apiKey: apiKey,
    });

    this.awsRegion = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    this.awsBucket = this.configService.get<string>('AWS_S3_BUCKET') || '';

    const awsAccessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID') || '';
    const awsSecretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY') || '';

    this.s3Client = new S3Client({
      region: this.awsRegion,
      credentials: {
        accessKeyId: awsAccessKeyId,
        secretAccessKey: awsSecretAccessKey,
      },
    });
  }

  /**
   * Download audio file from S3
   */
  private async downloadFromS3(s3Url: string): Promise<string> {
    try {
      // Parse S3 URL to extract bucket and key
      const url = new URL(s3Url);
      let key: string;

      if (url.hostname.includes('s3')) {
        // Format: https://bucket.s3.region.amazonaws.com/key or https://s3.region.amazonaws.com/bucket/key
        const pathParts = url.pathname.split('/').filter(part => part);
        if (url.hostname.startsWith(this.awsBucket)) {
          key = pathParts.join('/');
        } else {
          key = pathParts.slice(1).join('/');
        }
      } else {
        // Other formats
        key = url.pathname.substring(1); // Remove leading slash
      }

      this.logger.log(`Downloading from S3: ${this.awsBucket}/${key}`);

      const command = new GetObjectCommand({
        Bucket: this.awsBucket,
        Key: key,
      });

      const response = await this.s3Client.send(command);
      const stream = response.Body as Readable;

      // Create temporary file
      const tempDir = os.tmpdir();
      const tempFilePath = path.join(tempDir, `call_audio_${Date.now()}.mp3`);

      // Write stream to file
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(tempFilePath);
        stream.pipe(writeStream);
        writeStream.on('finish', () => resolve());
        writeStream.on('error', reject);
      });

      this.logger.log(`Downloaded audio to: ${tempFilePath}`);
      return tempFilePath;
    } catch (error) {
      this.logger.error(`Failed to download from S3: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Transcribe audio file using ElevenLabs with speaker diarization
   */
  async transcribeAudio(s3Url: string): Promise<{
    fullText: string;
    segments: Array<{
      speaker: string;
      text: string;
      start: number;
      end: number;
      words?: Array<{
        word: string;
        start: number;
        end: number;
      }>;
    }>;
    rawResponse: any;
  }> {
    let tempFilePath: string | null = null;

    try {
      this.logger.log(`Starting transcription for audio: ${s3Url}`);

      // Download audio from S3
      tempFilePath = await this.downloadFromS3(s3Url);

      // Read the audio file
      const audioBuffer = fs.readFileSync(tempFilePath);

      // Transcribe using ElevenLabs
      this.logger.log('Calling ElevenLabs transcription API...');

      const transcriptionResponse = await this.elevenLabsClient.speechToText.convert({
        file: audioBuffer,
        languageCode: 'en', // Adjust based on your needs
        numSpeakers: 2, // Agent and customer
        diarize: true, // Enable speaker diarization
        modelId: 'scribe_v1',
      });

      this.logger.log('ElevenLabs transcription completed');

      // Parse the response
      const segments: Array<{
        speaker: string;
        text: string;
        start: number;
        end: number;
        words?: Array<{
          word: string;
          start: number;
          end: number;
        }>;
      }> = [];
      let fullText = '';

      // The response is a SpeechToTextChunkResponseModel with words array
      // We need to group words by speakerId to create segments
      const response = transcriptionResponse as any;

      if (response.words && Array.isArray(response.words)) {
        let currentSegment: {
          speaker: string;
          text: string;
          start: number;
          end: number;
          words: Array<{ word: string; start: number; end: number }>;
        } | null = null;

        for (const word of response.words) {
          const speakerId = word.speakerId || 'unknown';

          if (!currentSegment || currentSegment.speaker !== speakerId) {
            // Save previous segment if exists
            if (currentSegment) {
              segments.push(currentSegment);
              fullText += `[${currentSegment.speaker}] ${currentSegment.text}\n`;
            }
            // Start new segment
            currentSegment = {
              speaker: speakerId,
              text: word.text || '',
              start: word.start || 0,
              end: word.end || 0,
              words: [{
                word: word.text || '',
                start: word.start || 0,
                end: word.end || 0,
              }],
            };
          } else {
            // Continue current segment
            currentSegment.text += ' ' + (word.text || '');
            currentSegment.end = word.end || currentSegment.end;
            currentSegment.words.push({
              word: word.text || '',
              start: word.start || 0,
              end: word.end || 0,
            });
          }
        }

        // Don't forget the last segment
        if (currentSegment) {
          segments.push(currentSegment);
          fullText += `[${currentSegment.speaker}] ${currentSegment.text}\n`;
        }
      } else if (response.text) {
        // Fallback: if no words array, use the full text
        fullText = response.text;
        segments.push({
          speaker: 'unknown',
          text: response.text,
          start: 0,
          end: 0,
          words: [],
        });
      }

      return {
        fullText,
        segments,
        rawResponse: transcriptionResponse,
      };
    } catch (error) {
      this.logger.error(`Transcription failed: ${error.message}`, error.stack);
      throw error;
    } finally {
      // Clean up temporary file
      if (tempFilePath && fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
          this.logger.log(`Cleaned up temporary file: ${tempFilePath}`);
        } catch (cleanupError) {
          this.logger.warn(`Failed to clean up temporary file: ${cleanupError.message}`);
        }
      }
    }
  }

  /**
   * Format transcription for ChatGPT analysis
   */
  formatTranscriptionForAnalysis(segments: Array<{
    speaker: string;
    text: string;
    start: number;
    end: number;
  }>): string {
    return segments
      .map(segment => {
        const timestamp = this.formatTimestamp(segment.start);
        return `[${timestamp}] ${segment.speaker}: ${segment.text}`;
      })
      .join('\n');
  }

  /**
   * Format seconds to MM:SS
   */
  private formatTimestamp(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
}
