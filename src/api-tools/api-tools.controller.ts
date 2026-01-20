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
  BadRequestException,
} from "@nestjs/common";
import { ApiToolsService } from "./api-tools.service";
import { CreateApiToolDto } from "./dto/create-api-tool.dto";
import { UpdateApiToolDto } from "./dto/update-api-tool.dto";
import { ReceiveApiToolResponseDto } from "./dto/receive-api-tool-response.dto";

@Controller("api-tools")
export class ApiToolsController {
  constructor(private readonly apiToolsService: ApiToolsService) {}

  /**
   * Create a new API tool
   * POST /api/api-tools
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createApiToolDto: CreateApiToolDto) {
    return this.apiToolsService.create(createApiToolDto);
  }

  /**
   * Get all API tools (with optional filters)
   * GET /api/api-tools?brand=xxx&trigger=call.end&isActive=true
   */
  @Get()
  findAll(
    @Query("brand") brand?: string,
    @Query("trigger") trigger?: "call.start" | "call.end",
    @Query("isActive") isActive?: string
  ) {
    const filters: any = {};

    if (brand) filters.brand = brand;
    if (trigger) filters.trigger = trigger;
    if (isActive !== undefined) filters.isActive = isActive === "true";

    return this.apiToolsService.findAll(filters);
  }

  /**
   * Get a single API tool by ID
   * GET /api/api-tools/:id
   */
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.apiToolsService.findOne(id);
  }

  /**
   * Update an API tool
   * PATCH /api/api-tools/:id
   */
  @Patch(":id")
  update(@Param("id") id: string, @Body() updateApiToolDto: UpdateApiToolDto) {
    return this.apiToolsService.update(id, updateApiToolDto);
  }

  /**
   * Delete an API tool
   * DELETE /api/api-tools/:id
   */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id") id: string) {
    await this.apiToolsService.remove(id);
  }

  /**
   * Manually trigger API tools for a call (useful for testing)
   * POST /api/api-tools/execute/:callId
   */
  @Post("execute/:callId")
  @HttpCode(HttpStatus.OK)
  async executeForCall(
    @Param("callId") callId: string,
    @Query("trigger") trigger: "call.start" | "call.end" = "call.end"
  ) {
    await this.apiToolsService.executeToolsForTrigger(callId, trigger);
    return {
      message: `API tools executed for call ${callId} at trigger ${trigger}`,
    };
  }

  /**
   * Receive API tool response from external API
   * This endpoint is called by external APIs to send back response data
   * POST /api/api-tools/receive-response
   *
   * Accepts two formats:
   * 1. { callRoomName: "...", data: {...}, source?: "..." }
   * 2. { callRoomName: "...", field1: "...", field2: "...", source?: "..." }
   */
  @Post("receive-response")
  @HttpCode(HttpStatus.OK)
  async receiveApiToolResponse(@Body() body: any) {
    // Extract callRoomName and source
    const { callRoomName, source, data, ...restFields } = body;

    if (!callRoomName) {
      throw new BadRequestException("callRoomName is required");
    }

    // If 'data' field exists, use it; otherwise, use all other fields (except callRoomName and source)
    const responseData = data || restFields;

    const result = await this.apiToolsService.receiveApiToolResponse(
      callRoomName,
      responseData,
      source
    );
    return {
      success: true,
      message: "API tool response received and stored",
      callId: result.callId,
    };
  }
}
