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
import { ConversationScenariosService } from "./conversation-scenarios.service";
import { CreateConversationScenariosDto } from "./dto/create-conversation-scenarios.dto";
import { UpdateConversationScenariosDto } from "./dto/update-conversation-scenarios.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("conversation-scenarios")
export class ConversationScenariosController {
  constructor(
    private readonly conversationScenariosService: ConversationScenariosService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createDto: CreateConversationScenariosDto) {
    return this.conversationScenariosService.create(createDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(@Query("brandId") brandId?: string) {
    return this.conversationScenariosService.findAll(brandId);
  }

  @Get("default")
  findDefault(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.conversationScenariosService.findDefault(brandId, convId);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  findOne(@Param("id") id: string) {
    return this.conversationScenariosService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateConversationScenariosDto
  ) {
    return this.conversationScenariosService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  remove(@Param("id") id: string) {
    return this.conversationScenariosService.remove(id);
  }
}

