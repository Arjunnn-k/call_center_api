import {
  Controller,
  Get,
  Put,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AppSettingsService } from './app-settings.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('app-settings')
@UseGuards(JwtAuthGuard)
export class AppSettingsController {
  constructor(private readonly appSettingsService: AppSettingsService) {}

  @Get()
  async getSettings() {
    return this.appSettingsService.getSettings();
  }

  @Put('default-sip-trunk')
  async setDefaultSipTrunk(@Body() body: { sipTrunkId: string }, @Request() req: any) {
    const userId = req.user?.userId;
    return this.appSettingsService.setDefaultSipTrunk(body.sipTrunkId, userId);
  }
}
