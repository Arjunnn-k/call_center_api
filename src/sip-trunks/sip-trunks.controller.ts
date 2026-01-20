import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { SipTrunksService, CreateSipTrunkDto, UpdateSipTrunkDto } from './sip-trunks.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('sip-trunks')
@UseGuards(JwtAuthGuard)
export class SipTrunksController {
  constructor(private readonly sipTrunksService: SipTrunksService) {}

  @Post()
  async create(@Body() createDto: CreateSipTrunkDto) {
    return this.sipTrunksService.create(createDto);
  }

  @Get()
  async findAll() {
    return this.sipTrunksService.findAll();
  }

  @Get('active')
  async findActive() {
    return this.sipTrunksService.findActive();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.sipTrunksService.findOne(id);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateDto: UpdateSipTrunkDto) {
    return this.sipTrunksService.update(id, updateDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.sipTrunksService.remove(id);
    return { message: 'SIP trunk deleted successfully' };
  }
}
