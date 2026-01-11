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
  Request,
} from '@nestjs/common';
import { ContactsService } from './contacts.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { BulkImportContactsDto } from './dto/bulk-import-contacts.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('contacts')
// @UseGuards(JwtAuthGuard) // Temporarily disabled for testing
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Post()
  create(@Body() createContactDto: CreateContactDto, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.create(createContactDto, brandId);
  }

  @Get()
  findAll(@Query() query: any, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.findAll(brandId, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.findOne(id, brandId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateContactDto: UpdateContactDto,
    @Request() req,
  ) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.update(id, updateContactDto, brandId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.remove(id, brandId);
  }

  @Post('bulk-import')
  bulkImport(@Body() bulkImportDto: BulkImportContactsDto, @Request() req) {
    const brandId = req.user?.brand?.id || '68d13d162c65473076134bc3'; // Default brand ID for testing
    return this.contactsService.bulkImport(bulkImportDto, brandId);
  }
}
