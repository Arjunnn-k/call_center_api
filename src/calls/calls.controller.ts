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
} from '@nestjs/common';
import { CallsService } from './calls.service';
import { CreateSingleCallDto } from './dto/create-single-call.dto';
import { CreateBulkCallQueueDto } from './dto/create-bulk-call-queue.dto';
import { UpdateCallStatusDto } from './dto/update-call-status.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('calls')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Post('single')
  createSingleCall(
    @Body() createSingleCallDto: CreateSingleCallDto,
    @Request() req,
  ) {
    const userId = req.user?.id || '68d13d162c65473076134bc4'; // Default user ID for testing
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.createSingleCall(
      createSingleCallDto,
      userId,
      brandId,
    );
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
}
