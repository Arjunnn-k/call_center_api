import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { Model } from 'mongoose';
import { getModelToken } from '@nestjs/mongoose';
import { User } from '../entities/user.entity';

async function initDefaultUser() {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const userModel = app.get<Model<User>>(getModelToken(User.name));

    // Check if default user already exists
    let defaultUser = await userModel.findOne({ email: 'default@test.com' });

    if (!defaultUser) {
      // Create default user
      defaultUser = new userModel({
        email: 'default@test.com',
        password: '$2a$12$hashedpassword', // Dummy hashed password
        name: 'Default User',
        role: 'agent',
        brand: '68d13d162c65473076134bc3', // Default brand ID
        profile: {},
        preferences: {
          notifications: true,
          theme: 'system',
          language: 'en',
        },
        isActive: true,
      });

      await defaultUser.save();
      console.log('✓ Default user created with ID:', defaultUser._id);
    } else {
      console.log('✓ Default user already exists with ID:', defaultUser._id);
    }

    console.log('Default user ID:', defaultUser._id.toString());
  } catch (error) {
    console.error('Error initializing default user:', error);
  } finally {
    await app.close();
  }
}

initDefaultUser();
