import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Contact, ContactDocument } from '../entities/contact.entity';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { BulkImportContactsDto } from './dto/bulk-import-contacts.dto';

@Injectable()
export class ContactsService {
  constructor(
    @InjectModel(Contact.name) private contactModel: Model<ContactDocument>,
  ) {}

  async create(createContactDto: CreateContactDto, brandId: string) {
    // Check if contact with same phone already exists in this brand
    const existingContact = await this.contactModel.findOne({
      phone: createContactDto.phone,
      brand: brandId,
      isActive: true,
    });

    if (existingContact) {
      throw new ConflictException(
        'Contact with this phone number already exists',
      );
    }

    const contact = new this.contactModel({
      ...createContactDto,
      brand: brandId,
      source: createContactDto.source || 'manual',
      tags: createContactDto.tags || [],
    });

    return contact.save();
  }

  async findAll(brandId: string, query: any) {
    const { page = 1, limit = 10, search = '', tags = '' } = query;
    const skip = (Number(page) - 1) * Number(limit);

    // Build query
    const filter: any = { brand: brandId, isActive: true };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { 'vehicle.name': { $regex: search, $options: 'i' } },
      ];
    }

    if (tags) {
      const tagArray = tags
        .toString()
        .split(',')
        .map((tag: string) => tag.trim());
      filter.tags = { $in: tagArray };
    }

    const contacts = await this.contactModel
      .find(filter)
      .populate('brand', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await this.contactModel.countDocuments(filter);

    return {
      contacts,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    };
  }

  async findOne(id: string, brandId: string) {
    const contact = await this.contactModel
      .findOne({ _id: id, brand: brandId })
      .populate('brand', 'name');

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    return contact;
  }

  async update(
    id: string,
    updateContactDto: UpdateContactDto,
    brandId: string,
  ) {
    // Check if phone number is being updated and if it conflicts
    if ((updateContactDto as any).phone) {
      const existingContact = await this.contactModel.findOne({
        phone: (updateContactDto as any).phone,
        brand: brandId,
        _id: { $ne: id },
        isActive: true,
      });

      if (existingContact) {
        throw new ConflictException(
          'Contact with this phone number already exists',
        );
      }
    }

    const contact = await this.contactModel
      .findOneAndUpdate({ _id: id, brand: brandId }, updateContactDto, {
        new: true,
        runValidators: true,
      })
      .populate('brand', 'name');

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    return contact;
  }

  async remove(id: string, brandId: string) {
    const contact = await this.contactModel.findOneAndUpdate(
      { _id: id, brand: brandId },
      { isActive: false },
      { new: true },
    );

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    return { message: 'Contact deleted successfully' };
  }

  async bulkImport(bulkImportDto: BulkImportContactsDto, brandId: string) {
    const { contacts } = bulkImportDto;
    const newContacts: any[] = [];
    const existingContacts: any[] = [];
    const allContactIds: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < contacts.length; i++) {
      const contactData = contacts[i];

      if (!contactData.name || !contactData.phone) {
        errors.push(`Row ${i + 1}: Name and phone are required`);
        continue;
      }

      // Check if contact already exists
      const existingContact = await this.contactModel.findOne({
        phone: contactData.phone,
        brand: brandId,
        isActive: true,
      });

      if (existingContact) {
        existingContacts.push({
          id: (existingContact._id as any).toString(),
          phone: contactData.phone,
          name: contactData.name,
          status: 'existing',
        });
        allContactIds.push((existingContact._id as any).toString());
      } else {
        newContacts.push({
          ...contactData,
          brand: brandId,
          source: 'excel_import',
          tags: contactData.tags || [],
        });
      }
    }

    // Bulk insert new contacts
    const createdContacts = newContacts.length > 0
      ? await this.contactModel.insertMany(newContacts)
      : [];

    // Add created contact IDs to the list
    const createdContactIds = createdContacts.map(contact => contact._id.toString());
    allContactIds.push(...createdContactIds);

    return {
      message: `Processed ${contacts.length} contacts`,
      data: {
        imported: createdContacts.length,
        existing: existingContacts.length,
        total: contacts.length,
        errors: errors.length > 0 ? errors : undefined,
        allContactIds, // Returns all contact IDs for call scheduling
        existingContacts,
        newContacts: createdContacts.map(contact => ({
          id: contact._id.toString(),
          phone: contact.phone,
          name: contact.name,
          status: 'created',
        })),
      },
    };
  }
}
