import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { Brand } from '../entities/brand.entity';
import { User } from '../entities/user.entity';
import { Contact } from '../entities/contact.entity';

async function initializeDatabase() {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const brandModel = app.get<Model<Brand>>(getModelToken(Brand.name));
    const userModel = app.get<Model<User>>(getModelToken(User.name));
    const contactModel = app.get<Model<Contact>>(getModelToken(Contact.name));

    console.log('Connected to MongoDB');

    // Create default brand
    let brand = await brandModel.findOne({ name: 'Default Brand' });
    if (!brand) {
      brand = new brandModel({
        name: 'Default Brand',
        description: 'Default brand for AI Caller application',
        settings: {
          timezone: 'Asia/Kolkata',
          businessHours: {
            start: '09:00',
            end: '18:00',
          },
          callSettings: {
            maxCallDuration: 30,
            retryAttempts: 3,
            callInterval: 5,
          },
        },
      });
      await brand.save();
      console.log('✅ Created default brand');
    }

    // Create admin user
    const adminEmail = 'admin@aicaller.com';
    let adminUser = await userModel.findOne({ email: adminEmail });
    if (!adminUser) {
      const hashedPassword = await bcrypt.hash('admin123', 12);
      adminUser = new userModel({
        email: adminEmail,
        password: hashedPassword,
        name: 'Admin User',
        role: 'admin',
        brand: brand._id,
        profile: {
          phone: '+91 98765 43210',
          department: 'Administration',
        },
        preferences: {
          notifications: true,
          theme: 'system',
          language: 'en',
        },
      });
      await adminUser.save();
      console.log('✅ Created admin user');
    }

    // Create sample contacts
    const sampleContacts = [
      {
        name: 'Rajesh Kumar',
        phone: '+91 95498 87799',
        email: 'rajesh.kumar@email.com',
        vehicle: {
          name: 'Maruti Swift',
          price: 650000,
          year: 2023,
          variant: 'VXI',
        },
        gender: 'male',
        address: {
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
        },
        notes: 'Interested in financing options',
        tags: ['hot-lead', 'financing'],
        source: 'manual',
        brand: brand._id,
      },
      {
        name: 'Priya Sharma',
        phone: '+91 98183 58766',
        email: 'priya.sharma@email.com',
        vehicle: {
          name: 'Honda City',
          price: 1200000,
          year: 2023,
          variant: 'VX',
        },
        gender: 'female',
        address: {
          city: 'Delhi',
          state: 'Delhi',
          pincode: '110001',
        },
        notes: 'Wants test drive appointment',
        tags: ['test-drive', 'premium'],
        source: 'manual',
        brand: brand._id,
      },
      {
        name: 'Amit Singh',
        phone: '+91 98826 50047',
        email: 'amit.singh@email.com',
        vehicle: {
          name: 'Hyundai Creta',
          price: 1100000,
          year: 2023,
          variant: 'SX',
        },
        gender: 'male',
        address: {
          city: 'Bangalore',
          state: 'Karnataka',
          pincode: '560001',
        },
        notes: 'Looking for SUV under 12 lakhs',
        tags: ['suv', 'budget-conscious'],
        source: 'manual',
        brand: brand._id,
      },
    ];

    for (const contactData of sampleContacts) {
      const existingContact = await contactModel.findOne({
        phone: contactData.phone,
        brand: brand._id,
      });

      if (!existingContact) {
        const contact = new contactModel(contactData);
        await contact.save();
        console.log(`✅ Created contact: ${contactData.name}`);
      }
    }

    console.log('\n🎉 Database initialization completed successfully!');
    console.log('\n📋 Default credentials:');
    console.log('Email: admin@aicaller.com');
    console.log('Password: admin123');
    console.log('\n🌐 API Endpoints:');
    console.log('Base URL: http://localhost:6011/api');
    console.log('Login: POST /api/auth/login');
    console.log('Register: POST /api/auth/register');
    console.log('Get Current User: GET /api/auth/me');
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
  } finally {
    await app.close();
  }
}

// Run the initialization
initializeDatabase();
