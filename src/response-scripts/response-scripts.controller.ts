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
import { ResponseScriptsService } from "./response-scripts.service";
import { CreateResponseScriptsDto } from "./dto/create-response-scripts.dto";
import { UpdateResponseScriptsDto } from "./dto/update-response-scripts.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("response-scripts")
export class ResponseScriptsController {
  constructor(
    private readonly responseScriptsService: ResponseScriptsService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createDto: CreateResponseScriptsDto) {
    return this.responseScriptsService.create(createDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.responseScriptsService.findAll(brandId, convId);
  }

  @Get("by-conversation-id/:conversationId")
  @UseGuards(JwtAuthGuard)
  findByConversationId(
    @Param("conversationId") conversationId: string,
    @Query("brandId") brandId?: string
  ) {
    return this.responseScriptsService.findByConversationId(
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
    return this.responseScriptsService.findDefault(brandId, convId);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  findOne(@Param("id") id: string) {
    return this.responseScriptsService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateResponseScriptsDto
  ) {
    return this.responseScriptsService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  remove(@Param("id") id: string) {
    return this.responseScriptsService.remove(id);
  }
}

