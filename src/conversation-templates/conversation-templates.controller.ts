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
import { ConversationTemplatesService } from "./conversation-templates.service";
import { CreateConversationTemplateDto } from "./dto/create-conversation-template.dto";
import { UpdateConversationTemplateDto } from "./dto/update-conversation-template.dto";
import { UploadConversationDto } from "./dto/upload-conversation.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("conversation-templates")
@UseGuards(JwtAuthGuard)
export class ConversationTemplatesController {
  constructor(
    private readonly conversationTemplatesService: ConversationTemplatesService
  ) {}

  @Post()
  create(@Body() createDto: CreateConversationTemplateDto) {
    return this.conversationTemplatesService.create(createDto);
  }

  @Post("upload")
  uploadConversation(@Body() uploadDto: UploadConversationDto) {
    return this.conversationTemplatesService.uploadConversation(uploadDto);
  }

  @Get()
  findAll(@Query("brandId") brandId?: string) {
    return this.conversationTemplatesService.findAll(brandId);
  }

  @Get("by-conversation-id/:conversationId")
  findByConversationId(
    @Param("conversationId") conversationId: string,
    @Query("brandId") brandId?: string
  ) {
    return this.conversationTemplatesService.findByConversationId(
      parseInt(conversationId, 10),
      brandId
    );
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.conversationTemplatesService.findOne(id);
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateConversationTemplateDto
  ) {
    return this.conversationTemplatesService.update(id, updateDto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.conversationTemplatesService.remove(id);
  }
}
