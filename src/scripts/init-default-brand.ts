import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { Model } from 'mongoose';
import { getModelToken } from '@nestjs/mongoose';
import { Brand } from '../entities/brand.entity';

async function initDefaultBrand() {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const brandModel = app.get<Model<Brand>>(getModelToken(Brand.name));

    // Check if default brand already exists
    let defaultBrand = await brandModel.findOne({ name: 'Default Brand' });

    if (!defaultBrand) {
      // Create default brand
      defaultBrand = new brandModel({
        name: 'Default Brand',
        description: 'Default brand for testing and development',
        settings: {
          timezone: 'Asia/Kolkata',
          businessHours: { start: '09:00', end: '18:00' },
          callSettings: {
            maxCallDuration: 30,
            retryAttempts: 3,
            callInterval: 5,
          },
        },
      });

      await defaultBrand.save();
      console.log('✓ Default brand created with ID:', defaultBrand._id);
    } else {
      console.log('✓ Default brand already exists with ID:', defaultBrand._id);
    }

    console.log('Default brand ID:', defaultBrand._id.toString());
  } catch (error) {
    console.error('Error initializing default brand:', error);
  } finally {
    await app.close();
  }
}

initDefaultBrand();
