# Remote Server Deployment Guide

## Prerequisites
- Python 3.8 or higher
- Node.js and npm
- MongoDB running
- Access to your remote server via SSH

## Step-by-Step Deployment

### 1. Clone/Upload Your Repository
```bash
# SSH into your server
ssh user@your-server.com

# Clone or upload your project
cd /var/www  # or your preferred location
git clone <your-repo-url> 91w_aicallcenter_api
cd 91w_aicallcenter_api
```

### 2. Install Python Dependencies

#### Option A: System-wide Installation (Simpler)
```bash
# Install required Python packages
pip3 install livekit certifi python-dotenv aiohttp

# Make the script executable
chmod +x scripts/dispatchAgentCall.py
```

#### Option B: Virtual Environment (Recommended for Production)
```bash
# Create virtual environment
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate

# Install required packages
pip install livekit certifi python-dotenv aiohttp

# Deactivate (you can reactivate later if needed)
deactivate
```

**If using Option B (venv), update the service:**

Edit `src/call-queue/call-queue.service.ts` line 202:

```typescript
// Change from:
const command = `python3 ${scriptPath} ...`;

// To:
const command = `venv/bin/python3 ${scriptPath} ...`;
```

### 3. Configure Environment Variables

```bash
# Copy and edit your .env file
nano .env
```

**Required environment variables:**
```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/ai-caller

# Server
PORT=6011
NODE_ENV=production

# LiveKit (REQUIRED for calls)
LIVEKIT_URL=wss://livekit.91wheels.com
LIVEKIT_API_KEY=APImPKyuVdHa47A
LIVEKIT_API_SECRET=MfGo49BXXpEUAe8ptozVRXneLsOBAnKJpKMHnESrDkAB

# SIP Trunk (REQUIRED for calls)
SIP_OUTBOUND_TRUNK_ID=ST_T6vadtL9xWnq

# JWT
JWT_SECRET=your-production-secret-here
JWT_EXPIRES_IN=7d

# CORS
CORS_ORIGIN=https://your-frontend-domain.com
```

### 4. Install Node.js Dependencies

```bash
npm install
# or
yarn install
```

### 5. Build the Application

```bash
npm run build
# or
yarn build
```

### 6. Test the Python Script

```bash
# Test the dispatch script directly
python3 scripts/dispatchAgentCall.py \
  --phone "9625341429" \
  --name "Test User" \
  --gender male \
  --model "Honda Shine" \
  --price "₹85000" \
  --city "Gurgaon" \
  --agent-name "outbound-caller"

# You should see:
# ✓ Agent dispatched successfully!
```

### 7. Start the Application

#### Option A: Direct Start (for testing)
```bash
npm run start:prod
# or
node dist/main.js
```

#### Option B: Using PM2 (Recommended for Production)
```bash
# Install PM2 globally
npm install -g pm2

# Start the application
pm2 start dist/main.js --name "ai-caller-api"

# Save PM2 process list
pm2 save

# Set up PM2 to start on system boot
pm2 startup
```

### 8. Verify the Deployment

```bash
# Check if the API is running
curl http://localhost:6011/health

# Check PM2 status (if using PM2)
pm2 status

# Check logs
pm2 logs ai-caller-api
# or
tail -f logs/app.log
```

### 9. Set Up Nginx (Optional but Recommended)

```nginx
# /etc/nginx/sites-available/ai-caller-api
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:6011;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
# Enable the site
sudo ln -s /etc/nginx/sites-available/ai-caller-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## Troubleshooting

### Python Script Issues

1. **Check Python version:**
   ```bash
   python3 --version  # Should be 3.8+
   ```

2. **Verify packages are installed:**
   ```bash
   python3 -m pip show livekit
   python3 -m pip show certifi
   ```

3. **Check script permissions:**
   ```bash
   ls -la scripts/dispatchAgentCall.py
   chmod +x scripts/dispatchAgentCall.py
   ```

4. **Test script manually:**
   ```bash
   python3 scripts/dispatchAgentCall.py --phone "1234567890" --name "Test" --gender male --model "Test" --price "₹1000" --city "Test" --agent-name "outbound-caller"
   ```

### API Issues

1. **Check if MongoDB is running:**
   ```bash
   systemctl status mongod
   ```

2. **Check API logs:**
   ```bash
   pm2 logs ai-caller-api
   # or
   tail -f logs/app.log
   ```

3. **Verify environment variables:**
   ```bash
   cat .env | grep LIVEKIT
   ```

### Call Dispatch Issues

1. **Check LiveKit connection:**
   - Verify `LIVEKIT_URL` is correct
   - Verify `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` are correct
   - Check network connectivity to LiveKit server

2. **Check SIP Trunk:**
   - Verify `SIP_OUTBOUND_TRUNK_ID` is correct

3. **Monitor queue processing:**
   - Check cron job is running (every 10 seconds)
   - Verify calls are in "scheduled" status in MongoDB

## Important Notes

- **Security:** Never commit `.env` file to git. Use `.env.example` as a template.
- **Python Path:** If using venv, make sure to update the python path in `call-queue.service.ts`
- **Permissions:** Ensure the Node.js process has permission to execute python scripts
- **Monitoring:** Set up proper logging and monitoring for production

## Quick Commands Reference

```bash
# Restart API
pm2 restart ai-caller-api

# View logs
pm2 logs ai-caller-api

# Stop API
pm2 stop ai-caller-api

# Test Python script
python3 scripts/dispatchAgentCall.py --phone "XXX" --name "Test" --gender male --model "Test" --price "₹1000" --city "Test" --agent-name "outbound-caller"

# Check queue status (via API)
curl http://localhost:6011/api/call-queue/status
```
