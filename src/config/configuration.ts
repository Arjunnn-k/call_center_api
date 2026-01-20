export default () => ({
  port: parseInt(process.env.PORT || "6011", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  database: {
    uri: process.env.MONGODB_URI || "mongodb://localhost:27017/ai-caller",
  },
  jwt: {
    secret:
      process.env.JWT_SECRET ||
      "your-super-secret-jwt-key-here-change-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },
  aws: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || "us-east-1",
    s3Bucket: process.env.AWS_S3_BUCKET,
  },
  livekit: {
    apiKey: process.env.LIVEKIT_API_KEY,
    apiSecret: process.env.LIVEKIT_API_SECRET,
    wsUrl: process.env.LIVEKIT_WS_URL,
  },
  email: {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM,
  },
  redis: {
    url: process.env.REDIS_URL || "redis://localhost:6379",
  },
  logging: {
    level: process.env.LOG_LEVEL || "info",
    filePath: process.env.LOG_FILE_PATH || "./logs/app.log",
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000", 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100", 10),
  },
  fileUpload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE || "10485760", 10),
    allowedFileTypes: process.env.ALLOWED_FILE_TYPES?.split(",") || [
      "audio/mpeg",
      "audio/wav",
      "audio/mp3",
      "application/pdf",
    ],
  },
  call: {
    maxDuration: parseInt(process.env.MAX_CALL_DURATION || "3600", 10),
    timeout: parseInt(process.env.CALL_TIMEOUT || "300", 10),
  },
  callinsights: {
    apiUrl: process.env.CALLINSIGHTS_API_URL || "http://localhost:3009",
  },
});
