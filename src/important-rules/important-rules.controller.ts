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
import { ImportantRulesService } from "./important-rules.service";
import { CreateImportantRulesDto } from "./dto/create-important-rules.dto";
import { UpdateImportantRulesDto } from "./dto/update-important-rules.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("important-rules")
export class ImportantRulesController {
  constructor(
    private readonly importantRulesService: ImportantRulesService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createDto: CreateImportantRulesDto) {
    return this.importantRulesService.create(createDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Query("brandId") brandId?: string,
    @Query("conversationId") conversationId?: string
  ) {
    const convId = conversationId ? parseInt(conversationId, 10) : undefined;
    return this.importantRulesService.findAll(brandId, convId);
  }

  @Get("by-conversation-id/:conversationId")
  @UseGuards(JwtAuthGuard)
  findByConversationId(
    @Param("conversationId") conversationId: string,
    @Query("brandId") brandId?: string
  ) {
    return this.importantRulesService.findByConversationId(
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
    return this.importantRulesService.findDefault(brandId, convId);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  findOne(@Param("id") id: string) {
    return this.importantRulesService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateImportantRulesDto
  ) {
    return this.importantRulesService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  remove(@Param("id") id: string) {
    return this.importantRulesService.remove(id);
  }
}

