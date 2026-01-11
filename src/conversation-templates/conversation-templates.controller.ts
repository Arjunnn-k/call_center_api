import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ConversationTemplatesService } from './conversation-templates.service';
import {
  CreateConversationDto,
  UpdateConversationDto,
  GetConversationByBrandDto,
} from '../conversations/dto/conversation.dto';

@Controller('conversation-templates')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class ConversationTemplatesController {
  constructor(
    private readonly conversationTemplatesService: ConversationTemplatesService,
  ) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      message: 'Conversation templates service is running',
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createConversationDto: CreateConversationDto) {
    return await this.conversationTemplatesService.createConversationTemplate(
      createConversationDto,
    );
  }

  @Get()
  async findAll() {
    return await this.conversationTemplatesService.getAllConversationTemplates();
  }

  @Get('search')
  async search(@Query('q') searchTerm: string, @Query('brand') brand?: string) {
    return await this.conversationTemplatesService.searchConversationTemplates(
      searchTerm,
      brand,
    );
  }

  @Get('brand/:brand/active')
  async getActiveByBrand(@Param('brand') brand: string) {
    return await this.conversationTemplatesService.getActiveConversationTemplateByBrand(
      brand,
    );
  }

  @Get('brand/:brand')
  async findByBrand(
    @Param('brand') brand: string,
    @Query('isActive') isActive?: boolean,
  ) {
    const getConversationByBrandDto: GetConversationByBrandDto = {
      brand,
      isActive,
    };
    return await this.conversationTemplatesService.getConversationTemplatesByBrand(
      getConversationByBrandDto,
    );
  }

  @Get('name/:name')
  async findByName(@Param('name') name: string) {
    return await this.conversationTemplatesService.getConversationTemplateByName(
      name,
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.conversationTemplatesService.getConversationTemplateById(
      id,
    );
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateConversationDto: UpdateConversationDto,
  ) {
    return await this.conversationTemplatesService.updateConversationTemplate(
      id,
      updateConversationDto,
    );
  }

  @Patch(':id/activate')
  async activate(@Param('id') id: string) {
    return await this.conversationTemplatesService.activateConversationTemplate(
      id,
    );
  }

  @Patch(':id/deactivate')
  async deactivate(@Param('id') id: string) {
    return await this.conversationTemplatesService.deactivateConversationTemplate(
      id,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.conversationTemplatesService.deleteConversationTemplate(id);
  }
}
