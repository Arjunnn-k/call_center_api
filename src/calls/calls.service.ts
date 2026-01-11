import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Call, CallDocument } from '../entities/call.entity';
import { CallQueue, CallQueueDocument } from '../entities/call-queue.entity';
import { Contact, ContactDocument } from '../entities/contact.entity';
import { CreateSingleCallDto } from './dto/create-single-call.dto';
import { CreateBulkCallQueueDto } from './dto/create-bulk-call-queue.dto';
import { UpdateCallStatusDto } from './dto/update-call-status.dto';

@Injectable()
export class CallsService {
  constructor(
    @InjectModel(Call.name) private callModel: Model<CallDocument>,
    @InjectModel(CallQueue.name)
    private callQueueModel: Model<CallQueueDocument>,
    @InjectModel(Contact.name) private contactModel: Model<ContactDocument>,
  ) {}

  async createSingleCall(
    createSingleCallDto: CreateSingleCallDto,
    userId: string,
    brandId: any,
  ) {
    // If brandId is an object with a 'buffer' property, convert it to ObjectId
    let normalizedBrandId = brandId;
    if (
      brandId &&
      typeof brandId === 'object' &&
      brandId.buffer instanceof Uint8Array
    ) {
      normalizedBrandId = new Types.ObjectId(brandId.buffer);
    }

    // brand only needs a string input, so ensure normalizedBrandId is a string
    if (
      normalizedBrandId &&
      typeof normalizedBrandId === 'object' &&
      normalizedBrandId.toString
    ) {
      normalizedBrandId = normalizedBrandId.toString();
    }
    // Verify contact exists and belongs to the brand
    const contact = await this.contactModel.findOne({
      _id: new Types.ObjectId(createSingleCallDto.contactId),
      brand: normalizedBrandId,
      isActive: true,
    });

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    const call = new this.callModel({
      contact: new Types.ObjectId(createSingleCallDto.contactId),
      agent: new Types.ObjectId(userId),
      brand: new Types.ObjectId(normalizedBrandId),
      type: 'single',
      scheduledAt: createSingleCallDto.scheduledAt
        ? new Date(createSingleCallDto.scheduledAt)
        : new Date(),
      notes: createSingleCallDto.notes,
      status: 'scheduled',
    });

    await call.save();

    return this.callModel
      .findById(call._id)
      .populate('contact', 'name phone vehicle')
      .populate('agent', 'name email')
      .populate('brand', 'name');
  }

  async createBulkCallQueue(
    createBulkCallQueueDto: CreateBulkCallQueueDto,
    userId: string,
    brandId: string,
  ) {
    const {
      name,
      contactIds,
      startTime,
      endTime,
      callInterval = 5,
      maxRetries = 3,
    } = createBulkCallQueueDto;

    // Verify contacts exist and belong to the brand
    const contacts = await this.contactModel.find({
      _id: { $in: contactIds },
      brand: brandId,
      isActive: true,
    });

    const validContactIds = contacts.map((contact) => (contact._id as any).toString());
    const invalidContactIds = contactIds.filter(
      (id) => !validContactIds.includes(id),
    );

    if (validContactIds.length === 0) {
      throw new NotFoundException(
        'No valid contacts found for the given brand',
      );
    }

    // Log information about invalid contacts if any
    if (invalidContactIds.length > 0) {
      console.log(
        `⚠️  Skipping ${invalidContactIds.length} invalid contacts out of ${contactIds.length} total`,
      );
      console.log('Invalid contact IDs:', invalidContactIds);
    }

    // Create call queue
    const callQueue = new this.callQueueModel({
      name,
      brand: new Types.ObjectId(brandId),
      agent: new Types.ObjectId(userId),
      contacts: validContactIds.map((id) => new Types.ObjectId(id)),
      settings: {
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        callInterval,
        maxRetries,
      },
      progress: {
        total: validContactIds.length,
        completed: 0,
        failed: 0,
        currentIndex: 0,
      },
      status: 'pending',
    });

    await callQueue.save();

    // Create individual call records
    const calls = validContactIds.map((contactId: string) => ({
      contact: new Types.ObjectId(contactId),
      agent: new Types.ObjectId(userId),
      brand: new Types.ObjectId(brandId),
      type: 'bulk',
      status: 'scheduled',
      metadata: {
        callQueueId: (callQueue._id as any).toString(),
        bulkCallId: (callQueue._id as any).toString(),
        retryCount: 0,
        maxRetries,
      },
    }));

    await this.callModel.insertMany(calls);

    const populatedCallQueue = await this.callQueueModel
      .findById(callQueue._id)
      .populate('contacts', 'name phone vehicle')
      .populate('agent', 'name email')
      .populate('brand', 'name');

    return {
      callQueue: populatedCallQueue,
      summary: {
        totalContactsRequested: contactIds.length,
        validContactsProcessed: validContactIds.length,
        invalidContactsSkipped: invalidContactIds.length,
        invalidContactIds:
          invalidContactIds.length > 0 ? invalidContactIds : undefined,
      },
    };
  }

  async findAll(brandId: string, query: any) {
    const {
      page = 1,
      limit = 10,
      status = '',
      type = '',
      agentId = '',
      startDate = '',
      endDate = '',
    } = query;

    const skip = (Number(page) - 1) * Number(limit);

    // Build query
    const filter: any = { brand: new Types.ObjectId(brandId) };

    if (status) filter.status = status;
    if (type) filter.type = type;
    if (agentId) filter.agent = agentId;

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const calls = await this.callModel
      .find(filter)
      .populate('contact', 'name phone vehicle')
      .populate('agent', 'name email')
      .populate('brand', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await this.callModel.countDocuments(filter);

    return {
      calls,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    };
  }

  async findOne(id: string, brandId: string) {
    const call = await this.callModel
      .findOne({ _id: id, brand: new Types.ObjectId(brandId) })
      .populate('contact', 'name phone vehicle email address')
      .populate('agent', 'name email')
      .populate('brand', 'name');

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    return call;
  }

  async updateCallStatus(
    id: string,
    updateCallStatusDto: UpdateCallStatusDto,
    brandId: string,
  ) {
    const updateData: any = {};

    if (updateCallStatusDto.status) {
      updateData.status = updateCallStatusDto.status;

      // Set timestamps based on status
      if (
        updateCallStatusDto.status === 'in_progress' &&
        !updateData.startedAt
      ) {
        updateData.startedAt = new Date();
      } else if (
        updateCallStatusDto.status === 'completed' &&
        !updateData.completedAt
      ) {
        updateData.completedAt = new Date();
      }
    }

    if (updateCallStatusDto.notes) updateData.notes = updateCallStatusDto.notes;
    if (updateCallStatusDto.outcome)
      updateData.outcome = updateCallStatusDto.outcome;
    if (updateCallStatusDto.recordingUrl)
      updateData.recordingUrl = updateCallStatusDto.recordingUrl;
    if (updateCallStatusDto.s3Url)
      updateData.s3Url = updateCallStatusDto.s3Url;
    if (updateCallStatusDto.duration)
      updateData.duration = updateCallStatusDto.duration;
    if (updateCallStatusDto.scheduledAt)
      updateData.scheduledAt = new Date(updateCallStatusDto.scheduledAt);

    const call = await this.callModel
      .findOneAndUpdate({ _id: id, brand: new Types.ObjectId(brandId) }, updateData, {
        new: true,
        runValidators: true,
      })
      .populate('contact', 'name phone vehicle')
      .populate('agent', 'name email')
      .populate('brand', 'name');

    if (!call) {
      throw new NotFoundException('Call not found');
    }

    return call;
  }

  async getCallQueueStatus(id: string, brandId: string) {
    const callQueue = await this.callQueueModel
      .findOne({ _id: id, brand: new Types.ObjectId(brandId) })
      .populate('contacts', 'name phone vehicle')
      .populate('agent', 'name email')
      .populate('brand', 'name');

    if (!callQueue) {
      throw new NotFoundException('Call queue not found');
    }

    return callQueue;
  }

  async getCallStatistics(brandId: string, query: any) {
    const { startDate, endDate, agentId } = query;

    const matchQuery: any = { brand: new Types.ObjectId(brandId) };

    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
    }

    if (agentId) {
      matchQuery.agent = agentId;
    }

    const stats = await this.callModel.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          inProgress: {
            $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] },
          },
          scheduled: {
            $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] },
          },
          avgDuration: { $avg: '$duration' },
          totalDuration: { $sum: '$duration' },
        },
      },
    ]);

    const outcomeStats = await this.callModel.aggregate([
      { $match: { ...matchQuery, status: 'completed' } },
      {
        $group: {
          _id: '$outcome.result',
          count: { $sum: 1 },
        },
      },
    ]);

    return {
      overview: stats[0] || {
        total: 0,
        completed: 0,
        failed: 0,
        inProgress: 0,
        scheduled: 0,
        avgDuration: 0,
        totalDuration: 0,
      },
      outcomes: outcomeStats,
    };
  }

  async testContactLookup(contactId: string, brandId: string) {
    console.log('🔍 Test contact lookup:');
    console.log('Contact ID:', contactId);
    console.log('Brand ID:', brandId);

    // Test 1: Find contact without any filters
    const contact1 = await this.contactModel.findById(contactId);
    console.log('📞 Contact found by ID only:', contact1 ? 'YES' : 'NO');
    if (contact1) {
      console.log('Contact details:', {
        name: contact1.name,
        brand: contact1.brand,
        isActive: contact1.isActive,
      });
    }

    // Test 2: Find contact with brand filter (string)
    const contact2 = await this.contactModel.findOne({
      _id: contactId,
      brand: brandId,
      isActive: true,
    });
    console.log(
      '📞 Contact found with string brand filter:',
      contact2 ? 'YES' : 'NO',
    );

    // Test 3: Find contact with brand filter (ObjectId)
    const contact3 = await this.contactModel.findOne({
      _id: contactId,
      'brand._id': new Types.ObjectId(brandId),
      isActive: true,
    });
    console.log(
      '📞 Contact found with ObjectId brand filter:',
      contact3 ? 'YES' : 'NO',
    );

    return {
      contactId,
      brandId,
      foundById: !!contact1,
      foundWithStringBrand: !!contact2,
      foundWithObjectIdBrand: !!contact3,
      contactDetails: contact1
        ? {
            name: contact1.name,
            brand: contact1.brand,
            isActive: contact1.isActive,
          }
        : null,
    };
  }
}
