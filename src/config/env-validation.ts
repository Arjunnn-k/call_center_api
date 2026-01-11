import { Logger } from '@nestjs/common';

const logger = new Logger('EnvironmentValidation');

export function validateEnvironment() {
  const requiredVars = [
    'MONGODB_URI',
    'JWT_SECRET',
  ];

  const missingVars: string[] = [];
  const warningVars: string[] = [];

  // Check required variables
  requiredVars.forEach(varName => {
    if (!process.env[varName]) {
      missingVars.push(varName);
    }
  });

  // Check optional but recommended variables
  const recommendedVars = [
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_S3_BUCKET',
    'LIVEKIT_API_KEY',
    'LIVEKIT_API_SECRET',
    'SMTP_USER',
    'SMTP_PASS',
  ];

  recommendedVars.forEach(varName => {
    if (!process.env[varName]) {
      warningVars.push(varName);
    }
  });

  // Log results
  if (missingVars.length > 0) {
    logger.error(`❌ Missing required environment variables: ${missingVars.join(', ')}`);
    logger.error('Please set these variables in your .env file');
    process.exit(1);
  }

  if (warningVars.length > 0) {
    logger.warn(`⚠️ Missing recommended environment variables: ${warningVars.join(', ')}`);
    logger.warn('Some features may not work without these variables');
  }

  // Validate JWT secret strength
  const jwtSecret = process.env.JWT_SECRET;
  if (jwtSecret && jwtSecret.length < 32) {
    logger.warn('⚠️ JWT_SECRET is too short. Consider using a longer, more secure secret.');
  }

  // Validate MongoDB URI format
  const mongoUri = process.env.MONGODB_URI;
  if (mongoUri && !mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://')) {
    logger.warn('⚠️ MONGODB_URI should start with mongodb:// or mongodb+srv://');
  }

  // Validate port number
  const port = parseInt(process.env.PORT || '6011', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    logger.error('❌ PORT must be a valid number between 1 and 65535');
    process.exit(1);
  }

  logger.log('✅ Environment validation completed');
}
