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
import { ResponseTemplatesService } from './response-templates.service';
import {
  CreateResponseTemplateDto,
  UpdateResponseTemplateDto,
  GetResponseTemplateByBrandDto,
} from './dto/response-template.dto';

@Controller('response-templates')
export class ResponseTemplatesController {
  constructor(
    private readonly responseTemplatesService: ResponseTemplatesService,
  ) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      message: 'Response templates service is running',
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createResponseTemplateDto: CreateResponseTemplateDto) {
    return await this.responseTemplatesService.createResponseTemplate(
      createResponseTemplateDto,
    );
  }

  @Get()
  async findAll() {
    return await this.responseTemplatesService.getAllResponseTemplates();
  }

  @Get('active')
  async findAllActive() {
    return await this.responseTemplatesService.getActiveResponseTemplates();
  }

  @Get('search')
  async search(@Query('q') searchTerm: string, @Query('brand') brand?: string) {
    return await this.responseTemplatesService.searchResponseTemplates(
      searchTerm,
      brand,
    );
  }

  @Get('brand/:brand/active')
  async getActiveByBrand(@Param('brand') brand: string) {
    return await this.responseTemplatesService.getActiveResponseTemplateByBrand(
      brand,
    );
  }

  @Get('brand/:brand')
  async findByBrand(
    @Param('brand') brand: string,
    @Query('isActive') isActive?: boolean,
  ) {
    const getResponseTemplateByBrandDto: GetResponseTemplateByBrandDto = {
      brand,
      isActive,
    };
    return await this.responseTemplatesService.getResponseTemplatesByBrand(
      getResponseTemplateByBrandDto,
    );
  }

  @Get('name/:name')
  async findByName(@Param('name') name: string) {
    return await this.responseTemplatesService.getResponseTemplateByName(name);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.responseTemplatesService.getResponseTemplateById(id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateResponseTemplateDto: UpdateResponseTemplateDto,
  ) {
    return await this.responseTemplatesService.updateResponseTemplate(
      id,
      updateResponseTemplateDto,
    );
  }

  @Patch(':id/activate')
  async activate(@Param('id') id: string) {
    return await this.responseTemplatesService.activateResponseTemplate(id);
  }

  @Patch(':id/deactivate')
  async deactivate(@Param('id') id: string) {
    return await this.responseTemplatesService.deactivateResponseTemplate(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.responseTemplatesService.deleteResponseTemplate(id);
  }

  // ===== Callinsights Integration Endpoints =====

  /**
   * Get all templates from callinsights API
   * GET /response-templates/callinsights
   */
  @Get('callinsights')
  async getCallinsightsTemplates(@Query('status') status?: string) {
    const statusNum = status ? parseInt(status, 10) : undefined;
    return await this.responseTemplatesService.getCallinsightsTemplates(
      statusNum,
    );
  }

  /**
   * Get a template from callinsights by ID
   * GET /response-templates/callinsights/:id
   */
  @Get('callinsights/:id')
  async getCallinsightsTemplate(@Param('id') id: string) {
    return await this.responseTemplatesService.getCallinsightsTemplateById(id);
  }

  /**
   * Process a call with a response template from callinsights
   * POST /response-templates/process-call
   */
  @Post('process-call')
  @HttpCode(HttpStatus.ACCEPTED)
  async processCallWithTemplate(
    @Body() body: { callId: string; templateId: string },
  ) {
    if (!body.callId || !body.templateId) {
      return {
        error: 'callId and templateId are required',
      };
    }
    return await this.responseTemplatesService.processCallWithTemplate(
      body.callId,
      body.templateId,
    );
  }

  /**
   * Get processing status for a call
   * GET /response-templates/calls/:callId/processing-status
   */
  @Get('calls/:callId/processing-status')
  async getCallProcessingStatus(@Param('callId') callId: string) {
    return await this.responseTemplatesService.getCallProcessingStatus(callId);
  }
}
