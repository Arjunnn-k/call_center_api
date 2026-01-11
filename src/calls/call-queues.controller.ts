import { Controller, Get, Param, UseGuards, Request } from '@nestjs/common';
import { CallsService } from './calls.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('call-queues')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class CallQueuesController {
  constructor(private readonly callsService: CallsService) {}

  @Get(':id')
  getCallQueueStatus(@Param('id') id: string, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.callsService.getCallQueueStatus(id, brandId);
  }
}
