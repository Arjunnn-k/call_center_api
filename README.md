# AI Caller API - NestJS Backend

A comprehensive NestJS API server for the AI Caller application, providing authentication, user management, contact management, call tracking, and conversation analytics.

## 🚀 Features

- **Authentication & Authorization**: JWT-based authentication with role-based access control
- **Multi-tenant Architecture**: Brand-based data isolation
- **User Management**: CRUD operations with role management (admin, manager, agent)
- **Contact Management**: Customer/lead management with bulk import
- **Call Management**: Single and bulk calling with queue management
- **Conversation Tracking**: Message logging and sentiment analysis
- **Analytics & Reporting**: Call statistics and performance metrics
- **MongoDB Integration**: Optimized database operations with Mongoose
- **Input Validation**: Comprehensive DTO validation with class-validator
- **CORS Support**: Cross-origin resource sharing for frontend integration

## 📁 Project Structure

```
src/
├── auth/                    # Authentication module
│   ├── dto/                # Data Transfer Objects
│   ├── guards/             # JWT authentication guards
│   ├── strategies/         # Passport JWT strategy
│   ├── auth.controller.ts  # Authentication endpoints
│   ├── auth.service.ts     # Authentication business logic
│   └── auth.module.ts      # Authentication module
├── users/                  # User management module
│   ├── dto/                # User DTOs
│   ├── users.controller.ts # User endpoints
│   ├── users.service.ts    # User business logic
│   └── users.module.ts     # User module
├── contacts/               # Contact management module
│   ├── dto/                # Contact DTOs
│   ├── contacts.controller.ts # Contact endpoints
│   ├── contacts.service.ts # Contact business logic
│   └── contacts.module.ts  # Contact module
├── calls/                  # Call management module
│   ├── dto/                # Call DTOs
│   ├── calls.controller.ts # Call endpoints
│   ├── call-queues.controller.ts # Call queue endpoints
│   ├── calls.service.ts    # Call business logic
│   └── calls.module.ts     # Call module
├── conversations/          # Conversation tracking module
│   ├── dto/                # Conversation DTOs
│   ├── conversations.controller.ts # Conversation endpoints
│   ├── conversations.service.ts # Conversation business logic
│   └── conversations.module.ts # Conversation module
├── entities/               # MongoDB schemas
│   ├── brand.entity.ts     # Brand schema
│   ├── user.entity.ts      # User schema
│   ├── contact.entity.ts   # Contact schema
│   ├── call.entity.ts      # Call schema
│   ├── conversation.entity.ts # Conversation schema
│   └── call-queue.entity.ts # Call queue schema
├── config/                 # Configuration
│   └── configuration.ts    # Environment configuration
├── scripts/                # Database scripts
│   └── init-db.ts          # Database initialization
├── app.module.ts           # Main application module
└── main.ts                 # Application entry point
```

## 🛠️ Installation & Setup

### Prerequisites
- Node.js (v18 or higher)
- MongoDB (v5 or higher)
- npm or yarn

### 1. Install Dependencies
```bash
cd ai-caller-api
npm install
```

### 2. Environment Configuration
Create a `.env` file in the root directory:

```env
# Database
MONGODB_URI=mongodb://localhost:27017/ai-caller

# JWT
JWT_SECRET=your-super-secret-jwt-key-here-change-in-production
JWT_EXPIRES_IN=7d

# Server
PORT=3001
NODE_ENV=development

# CORS
CORS_ORIGIN=http://localhost:3000

# AWS S3 (for call recordings)
AWS_ACCESS_KEY_ID=your-aws-access-key
AWS_SECRET_ACCESS_KEY=your-aws-secret-key
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-s3-bucket-name
```

### 3. Start MongoDB
Make sure MongoDB is running:
```bash
# Using Docker
docker run -d -p 27017:27017 --name mongodb mongo:latest

# Or using local installation
mongod
```

### 4. Initialize Database
```bash
npm run init:db
```

This will create:
- ✅ Default brand
- ✅ Admin user (admin@aicaller.com / admin123)
- ✅ Sample contacts

### 5. Start the API Server
```bash
# Development mode
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

The API will be available at: `http://localhost:3001/api`

## 📡 API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `GET /api/auth/me` - Get current user

### Users
- `GET /api/users` - Get all users (with pagination, search, role filter)
- `POST /api/users` - Create new user
- `GET /api/users/:id` - Get user by ID
- `PATCH /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user
- `PATCH /api/users/:id/change-password` - Change password

### Contacts
- `GET /api/contacts` - Get all contacts (with pagination, search, tags filter)
- `POST /api/contacts` - Create new contact
- `POST /api/contacts/bulk-import` - Bulk import contacts
- `GET /api/contacts/:id` - Get contact by ID
- `PATCH /api/contacts/:id` - Update contact
- `DELETE /api/contacts/:id` - Soft delete contact

### Calls
- `GET /api/calls` - Get all calls (with filters)
- `GET /api/calls/statistics` - Get call statistics
- `POST /api/calls/single` - Create single call
- `POST /api/calls/bulk` - Create bulk call queue
- `GET /api/calls/:id` - Get call by ID
- `PATCH /api/calls/:id` - Update call status

### Call Queues
- `GET /api/call-queues/:id` - Get call queue status

### Conversations
- `GET /api/conversations` - Get conversation analytics
- `GET /api/conversations/call/:callId` - Get conversation by call ID
- `POST /api/conversations/call/:callId` - Create/update conversation
- `POST /api/conversations/call/:callId/message` - Add message to conversation

## 🔐 Authentication

### JWT Token
All protected endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <your-jwt-token>
```

### User Roles
- **admin**: Full system access, can manage users and brands
- **manager**: Can manage agents and view analytics
- **agent**: Can manage contacts and make calls

### Multi-tenant Security
- All data is isolated by brand
- Users can only access data from their assigned brand
- Brand information is automatically injected from JWT token

## 📊 Database Schema

### Brand
- Organization/company information
- Business settings and call configurations
- Timezone and business hours

### User
- System users with role-based permissions
- Profile information and preferences
- Brand association

### Contact
- Customer/lead information
- Vehicle details and contact information
- Tags and categorization

### Call
- Individual call records
- Status tracking and outcomes
- Recording and metadata

### Conversation
- Call transcripts and messages
- Sentiment analysis and key points
- AI-generated summaries

### CallQueue
- Bulk calling queue management
- Progress tracking and scheduling
- Results and error handling

## 🧪 Testing

### Run Tests
```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

### API Testing
Use tools like Postman or curl to test endpoints:

```bash
# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@aicaller.com","password":"admin123"}'

# Get contacts (with token)
curl -X GET http://localhost:3001/api/contacts \
  -H "Authorization: Bearer <your-jwt-token>"
```

## 🚀 Deployment

### Production Build
```bash
npm run build
npm run start:prod
```

### Environment Variables
Ensure all production environment variables are set:
- `MONGODB_URI`: Production MongoDB connection string
- `JWT_SECRET`: Strong, unique JWT secret
- `CORS_ORIGIN`: Frontend application URL
- `NODE_ENV`: Set to "production"

### Docker Deployment
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3001
CMD ["npm", "run", "start:prod"]
```

## 📝 API Documentation

### Request/Response Format
All API responses follow this format:
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

### Error Handling
```json
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error information"
}
```

### Pagination
List endpoints support pagination:
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 100,
    "pages": 10
  }
}
```

## 🔧 Development

### Code Style
```bash
# Format code
npm run format

# Lint code
npm run lint
```

### Database Scripts
```bash
# Initialize database
npm run init:db

# Custom scripts can be added to package.json
```

## 🆘 Troubleshooting

### Common Issues

1. **MongoDB Connection Error**
   - Ensure MongoDB is running
   - Check MONGODB_URI in environment variables
   - Verify network connectivity

2. **JWT Token Issues**
   - Check JWT_SECRET is set
   - Verify token format in requests
   - Ensure user exists and is active

3. **CORS Errors**
   - Update CORS_ORIGIN in environment variables
   - Check frontend URL matches CORS configuration

4. **Validation Errors**
   - Review DTO validation rules
   - Check request body format
   - Ensure required fields are provided

## 📞 Support

For issues and questions:
1. Check the troubleshooting section
2. Review API documentation
3. Check MongoDB logs
4. Verify environment configuration

---

**Ready to build amazing call center applications!** 🎉

The NestJS API provides a robust, scalable backend for your AI Caller application with comprehensive features for user management, contact tracking, call management, and conversation analytics.