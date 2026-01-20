import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ConversationFlowService } from "./conversation-flow.service";
import { CreateConversationFlowDto } from "./dto/create-conversation-flow.dto";
import { UpdateConversationFlowDto } from "./dto/update-conversation-flow.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("conversation-flow")
export class ConversationFlowController {
  constructor(
    private readonly conversationFlowService: ConversationFlowService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createDto: CreateConversationFlowDto) {
    return this.conversationFlowService.create(createDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.conversationFlowService.findAll(brandId, convId);
  }

  @Get("by-conversation-id/:conversationId")
  @UseGuards(JwtAuthGuard)
  findByConversationId(
    @Param("conversationId") conversationId: string,
    @Query("brandId") brandId?: string
  ) {
    return this.conversationFlowService.findByConversationId(
      parseInt(conversationId, 10),
      brandId
    );
  }

  @Get("default")
  findDefault(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.conversationFlowService.findDefault(brandId, convId);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  findOne(@Param("id") id: string) {
    return this.conversationFlowService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateConversationFlowDto
  ) {
    return this.conversationFlowService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  remove(@Param("id") id: string) {
    return this.conversationFlowService.remove(id);
  }
}

