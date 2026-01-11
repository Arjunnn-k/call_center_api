import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User, UserDocument } from '../entities/user.entity';
import { Brand, BrandDocument } from '../entities/brand.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Brand.name) private brandModel: Model<BrandDocument>,
    private jwtService: JwtService,
  ) {}

  async validateUser(
    email: string,
    pass: string,
  ): Promise<UserDocument | null> {
    const user = await this.userModel
      .findOne({ email, isActive: true })
      .populate('brand', 'name')
      .select('+password');

    if (user && (await bcrypt.compare(pass, user.password))) {
      return user;
    }
    return null;
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.email, loginDto.password);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Update last login
    await this.userModel.findByIdAndUpdate(user._id, { lastLogin: new Date() });

    const userObj = user.toObject();
    const payload = {
      sub: userObj._id.toString(),
      email: userObj.email,
      name: userObj.name,
      role: userObj.role,
      brand: {
        id: userObj.brand?._id?.toString() || '',
        name: userObj.brand?.name || '',
      },
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: userObj._id.toString(),
        email: userObj.email,
        name: userObj.name,
        role: userObj.role,
        brand: {
          id: userObj.brand?._id?.toString() || '',
          name: userObj.brand?.name || '',
        },
      },
    };
  }

  async register(registerDto: RegisterDto) {
    // Check if user already exists
    const existingUser = await this.userModel.findOne({
      email: registerDto.email,
    });
    if (existingUser) {
      throw new ConflictException('User already exists');
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(registerDto.password, saltRounds);

    // Get or create brand
    let brand: BrandDocument | null;
    if (registerDto.brandId) {
      brand = await this.brandModel.findById(registerDto.brandId);
    } else {
      // Create default brand if none specified
      brand = await this.brandModel.findOne({ name: 'Default Brand' });
      if (!brand) {
        brand = new this.brandModel({
          name: 'Default Brand',
          description: 'Default brand for AI Caller application',
        });
        await brand.save();
      }
    }

    if (!brand) {
      throw new UnauthorizedException('Invalid brand');
    }

    // Create user
    const user = new this.userModel({
      email: registerDto.email,
      password: hashedPassword,
      name: registerDto.name,
      role: registerDto.role || 'agent',
      brand: brand._id,
    });

    const savedUser = await user.save();
    const populatedUser = await savedUser.populate('brand', 'name');
    const userObj = populatedUser.toObject();

    const payload = {
      sub: String(userObj._id),
      email: userObj.email,
      name: userObj.name,
      role: userObj.role,
      brand: {
        id: (userObj.brand as any)?._id
          ? String((userObj.brand as any)._id)
          : '',
        name: (userObj.brand as any)?.name || '',
      },
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: String(userObj._id),
        email: userObj.email,
        name: userObj.name,
        role: userObj.role,
        brand: {
          id: (userObj.brand as any)?._id
            ? String((userObj.brand as any)._id)
            : '',
          name: (userObj.brand as any)?.name || '',
        },
      },
    };
  }

  async getCurrentUser(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .populate('brand', 'name')
      .select('-password');

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      brand: {
        id: user.brand._id,
        name: (user.brand as any).name,
      },
    };
  }
}
