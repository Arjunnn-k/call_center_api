import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { validateEnvironment } from './config/env-validation';

async function bootstrap() {
  // Validate environment variables
  validateEnvironment();

  // Disable default body parser to manually configure it
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });
  const configService = app.get(ConfigService);

  // Manually add body parsers with explicit path exclusion
  const express = await import('express');

  // CRITICAL: Skip body parsing entirely for file upload endpoints
  app.use((req, res, next) => {
    const url = req.url || '';
    const contentType = (req.headers['content-type'] || '').toLowerCase();

    // If this is the file upload endpoint, skip ALL body parsing
    if (url.includes('/llm-logs/upload') && contentType.includes('multipart/form-data')) {
      console.log(`🔍 [BYPASS] Skipping body parsers for file upload: ${url}`);
      return next();
    }

    next();
  });

  // Only parse JSON for non-multipart requests
  app.use((req, res, next) => {
    const url = req.url || '';
    const contentType = (req.headers['content-type'] || '').toLowerCase();

    // Skip file upload endpoint completely
    if (url.includes('/llm-logs/upload')) {
      return next();
    }

    // Parse JSON for other endpoints
    if (contentType.includes('application/json')) {
      return express.json({ limit: '10mb' })(req, res, next);
    }

    next();
  });

  // Only parse urlencoded for non-multipart requests
  app.use((req, res, next) => {
    const url = req.url || '';
    const contentType = (req.headers['content-type'] || '').toLowerCase();

    // Skip file upload endpoint completely
    if (url.includes('/llm-logs/upload')) {
      return next();
    }

    // Parse urlencoded for other endpoints
    if (contentType.includes('application/x-www-form-urlencoded')) {
      return express.urlencoded({ extended: true, limit: '10mb' })(req, res, next);
    }

    next();
  });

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
