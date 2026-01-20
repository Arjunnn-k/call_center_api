import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SipTrunk, SipTrunkDocument } from '../entities/sip-trunk.entity';

export class CreateSipTrunkDto {
  name: string;
  trunkId: string;
  description?: string;
  provider?: string;
  region?: string;
}

export class UpdateSipTrunkDto {
  name?: string;
  trunkId?: string;
  description?: string;
  provider?: string;
  region?: string;
  isActive?: boolean;
}

@Injectable()
export class SipTrunksService {
  constructor(
    @InjectModel(SipTrunk.name) private sipTrunkModel: Model<SipTrunkDocument>,
  ) {}

  async create(createDto: CreateSipTrunkDto): Promise<SipTrunk> {
    // Check if trunk with same name or trunkId already exists
    const existing = await this.sipTrunkModel.findOne({
      $or: [{ name: createDto.name }, { trunkId: createDto.trunkId }],
    });

    if (existing) {
      throw new ConflictException('SIP trunk with this name or trunk ID already exists');
    }

    const sipTrunk = new this.sipTrunkModel(createDto);
    return sipTrunk.save();
  }

  async findAll(): Promise<SipTrunk[]> {
    return this.sipTrunkModel.find().sort({ createdAt: -1 }).exec();
  }

  async findActive(): Promise<SipTrunk[]> {
    return this.sipTrunkModel.find({ isActive: true }).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<SipTrunk> {
    const sipTrunk = await this.sipTrunkModel.findById(id).exec();
    if (!sipTrunk) {
      throw new NotFoundException(`SIP trunk with ID ${id} not found`);
    }
    return sipTrunk;
  }

  async findByTrunkId(trunkId: string): Promise<SipTrunk> {
    const sipTrunk = await this.sipTrunkModel.findOne({ trunkId }).exec();
    if (!sipTrunk) {
      throw new NotFoundException(`SIP trunk with trunk ID ${trunkId} not found`);
    }
    return sipTrunk;
  }

  async update(id: string, updateDto: UpdateSipTrunkDto): Promise<SipTrunk> {
    // Check if trying to update to a name or trunkId that already exists
    if (updateDto.name || updateDto.trunkId) {
      const existing = await this.sipTrunkModel.findOne({
        _id: { $ne: id },
        $or: [
          ...(updateDto.name ? [{ name: updateDto.name }] : []),
          ...(updateDto.trunkId ? [{ trunkId: updateDto.trunkId }] : []),
        ],
      });

      if (existing) {
        throw new ConflictException('SIP trunk with this name or trunk ID already exists');
      }
    }

    const sipTrunk = await this.sipTrunkModel
      .findByIdAndUpdate(id, updateDto, { new: true })
      .exec();

    if (!sipTrunk) {
      throw new NotFoundException(`SIP trunk with ID ${id} not found`);
    }

    return sipTrunk;
  }

  async remove(id: string): Promise<void> {
    const result = await this.sipTrunkModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`SIP trunk with ID ${id} not found`);
    }
  }
}
