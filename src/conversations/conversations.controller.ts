import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ConversationsService } from './conversations.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { AddMessageDto } from './dto/add-message.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  getConversationAnalytics(@Query() query: any, @Request() req) {
    return this.conversationsService.getConversationAnalytics(
      req.user.brand.id,
      query,
    );
  }

  @Get('call/:callId')
  getConversationByCallId(@Param('callId') callId: string, @Request() req) {
    return this.conversationsService.getConversationByCallId(
      callId,
      req.user.brand.id,
    );
  }

  @Post('call/:callId')
  createOrUpdateConversation(
    @Param('callId') callId: string,
    @Body() createConversationDto: CreateConversationDto,
    @Request() req,
  ) {
    return this.conversationsService.createOrUpdateConversation(
      { ...createConversationDto, callId },
      req.user.brand.id,
    );
  }

  @Post('call/:callId/message')
  addMessageToConversation(
    @Param('callId') callId: string,
    @Body() addMessageDto: AddMessageDto,
    @Request() req,
  ) {
    return this.conversationsService.addMessageToConversation(
      { ...addMessageDto, callId },
      req.user.brand.id,
    );
  }
}
