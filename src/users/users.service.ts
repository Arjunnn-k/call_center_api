import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User, UserDocument } from '../entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async create(
    createUserDto: CreateUserDto,
    brandId: string,
    currentUser: any,
  ) {
    // Only admin and manager can create users
    if (!['admin', 'manager'].includes(currentUser.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    // Check if user already exists
    const existingUser = await this.userModel.findOne({
      email: createUserDto.email,
    });
    if (existingUser) {
      throw new ConflictException('User already exists');
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(
      createUserDto.password,
      saltRounds,
    );

    // Create user
    const user = new this.userModel({
      ...createUserDto,
      password: hashedPassword,
      brand: brandId,
      profile: createUserDto.profile || {},
      preferences: createUserDto.preferences || {},
    });

    await user.save();

    return this.userModel
      .findById(user._id)
      .populate('brand', 'name')
      .select('-password');
  }

  async findAll(brandId: string, query: any) {
    const { page = 1, limit = 10, search = '', role = '' } = query;
    const skip = (Number(page) - 1) * Number(limit);

    // Build query
    const filter: any = { brand: brandId };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    if (role) {
      filter.role = role;
    }

    const users = await this.userModel
      .find(filter)
      .populate('brand', 'name')
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await this.userModel.countDocuments(filter);

    return {
      users,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    };
  }

  async findOne(id: string, brandId: string) {
    const user = await this.userModel
      .findOne({ _id: id, brand: brandId })
      .populate('brand', 'name')
      .select('-password');

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    brandId: string,
    currentUser: any,
  ) {
    // Users can only update their own profile unless they're admin/manager
    if (
      currentUser.id !== id &&
      !['admin', 'manager'].includes(currentUser.role)
    ) {
      throw new ForbiddenException('Insufficient permissions');
    }

    // Remove password from update data if present
    delete (updateUserDto as any).password;

    const user = await this.userModel
      .findOneAndUpdate({ _id: id, brand: brandId }, updateUserDto, {
        new: true,
        runValidators: true,
      })
      .populate('brand', 'name')
      .select('-password');

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async remove(id: string, brandId: string, currentUser: any) {
    // Only admin can delete users
    if (currentUser.role !== 'admin') {
      throw new ForbiddenException('Insufficient permissions');
    }

    // Prevent self-deletion
    if (currentUser.id === id) {
      throw new ForbiddenException('Cannot delete your own account');
    }

    const user = await this.userModel.findOneAndDelete({
      _id: id,
      brand: brandId,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return { message: 'User deleted successfully' };
  }

  async changePassword(
    id: string,
    changePasswordDto: ChangePasswordDto,
    currentUser: any,
  ) {
    // Users can only change their own password
    if (currentUser.id !== id) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const user = await this.userModel.findById(id).select('+password');
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );
    if (!isCurrentPasswordValid) {
      throw new ForbiddenException('Current password is incorrect');
    }

    // Hash new password
    const saltRounds = 12;
    const hashedNewPassword = await bcrypt.hash(
      changePasswordDto.newPassword,
      saltRounds,
    );

    // Update password
    user.password = hashedNewPassword;
    await user.save();

    return { message: 'Password changed successfully' };
  }
}
