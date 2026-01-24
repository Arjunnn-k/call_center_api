import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { validateEnvironment } from './config/env-validation';

async function bootstrap() {
  // Validate environment variables
  validateEnvironment();
  
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Enable CORS for all origins
  app.enableCors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With'],
  });

  // Global validation pipe - temporarily disabled for batch transcripts
  // app.useGlobalPipes(
  //   new ValidationPipe({
  //     whitelist: true,
  //     forbidNonWhitelisted: true,
  //     transform: true,
  //     skipMissingProperties: true,
  //   }),
  // );

  // Global prefix
  app.setGlobalPrefix('api');

  const port = configService.get<number>('port') || 6011;
  await app.listen(port);
  app

  const nodeEnv = configService.get<string>('nodeEnv') || 'development';
  const baseUrl = nodeEnv === 'production'
    ? `https://your-domain.com/api`
    : `http://localhost:${port}/api`;

  console.log(`🚀 API is running on: ${baseUrl}`);
  console.log(`📊 Environment: ${nodeEnv}`);
}
bootstrap();
