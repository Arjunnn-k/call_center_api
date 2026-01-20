import { Controller, Post, Get, Query, Param, UseGuards, Req } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('analytics')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Post('analyze')
  async queueCallsForAnalysis(
    @Req() req: any,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('minDuration') minDuration?: string,
  ) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing

    if (!startDate || !endDate) {
      return {
        success: false,
        message: 'startDate and endDate are required',
      };
    }

    const result = await this.analyticsService.queueCallsForAnalysis(
      brandId,
      startDate,
      endDate,
      minDuration ? parseInt(minDuration) : 60,
    );

    return {
      success: true,
      data: result,
    };
  }

  @Get('queue-status')
  async getQueueStatus() {
    const status = await this.analyticsService.getQueueStatus();
    return {
      success: true,
      data: status,
    };
  }

  @Get('report')
  async getAnalyticsReport(
    @Req() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('minScore') minScore?: string,
    @Query('maxScore') maxScore?: string,
  ) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing

    const result = await this.analyticsService.getAnalyticsReport(
      brandId,
      startDate,
      endDate,
      minScore ? parseFloat(minScore) : undefined,
      maxScore ? parseFloat(maxScore) : undefined,
    );

    return {
      success: true,
      data: result,
    };
  }

  @Get('debug-calls')
  async debugCalls(@Req() req: any) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3';
    return this.analyticsService.debugCalls(brandId);
  }

  @Post('trigger/:callId')
  async triggerCallAnalysis(@Param('callId') callId: string) {
    const result = await this.analyticsService.triggerCallAnalysis(callId);
    return {
      success: result.success,
      message: result.message,
    };
  }

  @Post('trigger-by-url')
  async triggerCallAnalysisByS3Url(@Query('s3Url') s3Url: string) {
    if (!s3Url) {
      return {
        success: false,
        message: 's3Url query parameter is required',
      };
    }
    const result = await this.analyticsService.triggerCallAnalysisByS3Url(s3Url);
    return {
      success: result.success,
      message: result.message,
      callId: result.callId,
    };
  }
}
