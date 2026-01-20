import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
  Request,
  Logger,
} from '@nestjs/common';
import { CallsService } from './calls.service';
import { CreateSingleCallDto } from './dto/create-single-call.dto';
import { CreateBulkCallQueueDto } from './dto/create-bulk-call-queue.dto';
import { CreateApiCallDto } from './dto/create-api-call.dto';
import { UpdateCallStatusDto } from './dto/update-call-status.dto';
import { UpdateCallWebhookDto } from './dto/update-call-webhook.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('calls')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class CallsController {
  private readonly logger = new Logger(CallsController.name);

  constructor(private readonly callsService: CallsService) {}

  @Post('single')
  async createSingleCall(
    @Body() createSingleCallDto: CreateSingleCallDto,
    @Request() req,
  ) {
    try {
      const userId = req.user?.id || '68d13d162c65473076134bc4'; // Default user ID for testing
      const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
      const result = await this.callsService.createSingleCall(
        createSingleCallDto,
        userId,
        brandId,
      );
      return result;
    } catch (error: any) {
      // Re-throw to let NestJS handle it with proper status codes
      throw error;
    }
  }

  @Post('bulk')
  createBulkCallQueue(
    @Body() createBulkCallQueueDto: CreateBulkCallQueueDto,
    @Request() req,
  ) {
    const userId = req.user?.id || '68d13d162c65473076134bc4'; // Default user ID for testing
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.createBulkCallQueue(
      createBulkCallQueueDto,
      userId,
      brandId,
    );
  }

  /**
   * API endpoint for creating calls with contact details
   * POST /calls/api
   * Accepts contact details directly (name, phone, email) and creates/finds contact
   */
  @Post('api')
  async createCallFromApi(
    @Body() createApiCallDto: CreateApiCallDto,
    @Request() req,
  ) {
    try {
      const userId = req.user?.id || '68d13d162c65473076134bc4'; // Default user ID for testing
      const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
      const result = await this.callsService.createCallFromApi(
        createApiCallDto,
        userId,
        brandId,
      );
      return {
        success: true,
        message: 'Call created successfully and added to queue',
        data: result,
      };
    } catch (error: any) {
      // Re-throw to let NestJS handle it with proper status codes
      throw error;
    }
  }

  @Get()
  findAll(@Query() query: any, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.findAll(brandId, query);
  }

  @Get('statistics')
  getStatistics(@Query() query: any, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.getCallStatistics(brandId, query);
  }

  @Get('test/contact/:contactId')
  testContactLookup(@Param('contactId') contactId: string, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.testContactLookup(contactId, brandId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.findOne(id, brandId);
  }

  @Patch(':id')
  updateCallStatus(
    @Param('id') id: string,
    @Body() updateCallStatusDto: UpdateCallStatusDto,
    @Request() req,
  ) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.updateCallStatus(id, updateCallStatusDto, brandId);
  }

  /**
   * Test webhook endpoint - receives data from API tools and updates call
   * This endpoint is public (no auth) for easy testing
   * POST /api/calls/webhook/:callId
   */
  @Post('webhook/:callId')
  async updateCallFromWebhook(
    @Param('callId') callId: string,
    @Body() webhookData: UpdateCallWebhookDto,
  ) {
    this.logger.log(`Received webhook data for call ${callId}`);
    this.logger.log(`Webhook data: ${JSON.stringify(webhookData, null, 2)}`);

    return this.callsService.updateCallFromWebhook(callId, webhookData);
  }
}
