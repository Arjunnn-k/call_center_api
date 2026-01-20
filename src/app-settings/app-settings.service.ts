import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AppSettings, AppSettingsDocument } from '../entities/app-settings.entity';
import { SipTrunk, SipTrunkDocument } from '../entities/sip-trunk.entity';

@Injectable()
export class AppSettingsService {
  constructor(
    @InjectModel(AppSettings.name) private appSettingsModel: Model<AppSettingsDocument>,
    @InjectModel(SipTrunk.name) private sipTrunkModel: Model<SipTrunkDocument>,
  ) {}

  async getSettings() {
    let settings = await this.appSettingsModel
      .findOne({ key: 'global' })
      .populate('defaultSipTrunk')
      .exec();

    // Create default settings if they don't exist
    if (!settings) {
      settings = new this.appSettingsModel({ key: 'global' });
      await settings.save();
      settings = await this.appSettingsModel
        .findById(settings._id)
        .populate('defaultSipTrunk')
        .exec();
    }

    return settings;
  }

  async setDefaultSipTrunk(sipTrunkId: string, userId?: string) {
    // Verify SIP trunk exists
    const sipTrunk = await this.sipTrunkModel.findById(sipTrunkId).exec();
    if (!sipTrunk) {
      throw new NotFoundException(`SIP trunk with ID ${sipTrunkId} not found`);
    }

    if (!sipTrunk.isActive) {
      throw new BadRequestException('Cannot set an inactive SIP trunk as default');
    }

    // Update or create settings
    let settings = await this.appSettingsModel.findOne({ key: 'global' }).exec();

    if (!settings) {
      settings = new this.appSettingsModel({
        key: 'global',
        defaultSipTrunk: new Types.ObjectId(sipTrunkId),
        updatedBy: userId,
      });
    } else {
      settings.defaultSipTrunk = new Types.ObjectId(sipTrunkId);
      settings.updatedBy = userId;
    }

    await settings.save();

    return this.appSettingsModel
      .findById(settings._id)
      .populate('defaultSipTrunk')
      .exec();
  }

  async getDefaultSipTrunkId(): Promise<string | null> {
    const settings = await this.appSettingsModel
      .findOne({ key: 'global' })
      .exec();

    if (!settings || !settings.defaultSipTrunk) {
      return null;
    }

    return settings.defaultSipTrunk.toString();
  }
}
