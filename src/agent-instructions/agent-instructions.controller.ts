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
import { AgentInstructionsService } from "./agent-instructions.service";
import { CreateAgentInstructionsDto } from "./dto/create-agent-instructions.dto";
import { UpdateAgentInstructionsDto } from "./dto/update-agent-instructions.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("agent-instructions")
export class AgentInstructionsController {
  constructor(
    private readonly agentInstructionsService: AgentInstructionsService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createDto: CreateAgentInstructionsDto) {
    return this.agentInstructionsService.create(createDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.agentInstructionsService.findAll(brandId, convId);
  }

  @Get("by-conversation-id/:conversationId")
  @UseGuards(JwtAuthGuard)
  findByConversationId(
    @Param("conversationId") conversationId: string,
    @Query("brandId") brandId?: string
  ) {
    return this.agentInstructionsService.findByConversationId(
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
    return this.agentInstructionsService.findDefault(brandId, convId);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  findOne(@Param("id") id: string) {
    return this.agentInstructionsService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateAgentInstructionsDto
  ) {
    return this.agentInstructionsService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  remove(@Param("id") id: string) {
    return this.agentInstructionsService.remove(id);
  }
}

