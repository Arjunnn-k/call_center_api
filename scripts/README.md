# Agent Dispatch Scripts

This directory contains scripts for dispatching LiveKit agents for outbound calls.

## Scripts

### dispatchAgentCall.js (JavaScript/Node.js version)

This script dispatches an agent with metadata. The agent will create the SIP participant for making outbound calls.

**Note:** The Python version (`dispatchAgentCall.py`) has been removed. All functionality is now handled by the JavaScript version.

## Prerequisites

1. Install required dependencies:

```bash
npm install livekit-server-sdk dotenv
```

2. Make sure you have Node.js installed (v14 or higher recommended)

## Environment Variables

The script requires the following environment variables in your `.env` file (located in the project root):

```env
LIVEKIT_WS_URL=wss://your-livekit-server.com
# or
LIVEKIT_URL=wss://your-livekit-server.com

LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
```

## Usage

```bash
# Basic usage
node scripts/dispatchAgentCall.js --phone 9876543210

# With all options
node scripts/dispatchAgentCall.js \
  --phone 9876543210 \
  --name "John Doe" \
  --gender male \
  --model "Royal Enfield Classic 350" \
  --price "₹200000" \
  --city "Delhi" \
  --agent-name "outbound-caller"

# Make it executable (Unix/Linux/macOS)
chmod +x scripts/dispatchAgentCall.js
./scripts/dispatchAgentCall.js --phone 9876543210

# Get help
node scripts/dispatchAgentCall.js --help
```

## Arguments

### Required:
- `--phone <number>` - Phone number to call (will be prefixed with +91 if not already prefixed)

### Optional:
- `--name <name>` - Customer name (default: "Customer")
- `--gender <gender>` - Customer gender: male or female (default: "male")
- `--model <model>` - Vehicle model (default: "Honda Shine")
- `--price <price>` - Vehicle price (default: "₹85000")
- `--city <city>` - City name (default: "Gurgaon")
- `--agent-name <name>` - Agent name to dispatch (default: "outbound-caller")

## How It Works

1. The script loads LiveKit credentials from your `.env` file
2. Creates metadata with customer and vehicle information
3. Dispatches an agent to a room named `call-{phone_number}`
4. The agent receives the metadata and creates a SIP participant to initiate the call

## Metadata Structure

The script sends the following metadata to the agent:

```json
{
  "phone_number": "+919876543210",
  "dial_info": {
    "name": "John Doe",
    "gender": "male"
  },
  "vehicle_info": {
    "model": "Honda Shine",
    "price": "₹85000"
  },
  "city_name": "Gurgaon"
}
```

This metadata is available to the agent in `ctx.job.metadata`.

## Examples

### Example 1: Simple call dispatch
```bash
node scripts/dispatchAgentCall.js --phone 9876543210
```

### Example 2: Call with custom customer details
```bash
node scripts/dispatchAgentCall.js \
  --phone 9876543210 \
  --name "Priya Sharma" \
  --gender female
```

### Example 3: Call with custom vehicle details
```bash
node scripts/dispatchAgentCall.js \
  --phone 9876543210 \
  --name "Rahul Kumar" \
  --model "Yamaha R15" \
  --price "₹175000" \
  --city "Mumbai"
```

### Example 4: Using as a module in Node.js

```javascript
const { dispatchAgentCall } = require('./scripts/dispatchAgentCall');

async function makeCall() {
  try {
    const dispatch = await dispatchAgentCall({
      phoneNumber: '9876543210',
      name: 'John Doe',
      gender: 'male',
      model: 'Honda Shine',
      price: '₹85000',
      cityName: 'Gurgaon',
      agentName: 'outbound-caller'
    });

    console.log('Dispatch successful:', dispatch);
  } catch (error) {
    console.error('Failed to dispatch:', error);
  }
}

makeCall();
```

## Troubleshooting

### Error: "LIVEKIT_WS_URL or LIVEKIT_URL must be set in .env file"
- Make sure your `.env` file exists in the project root
- Check that `LIVEKIT_WS_URL` or `LIVEKIT_URL` is set in the `.env` file

### Error: "LIVEKIT_API_KEY must be set in .env file"
- Make sure `LIVEKIT_API_KEY` is set in your `.env` file

### Error: "LIVEKIT_API_SECRET must be set in .env file"
- Make sure `LIVEKIT_API_SECRET` is set in your `.env` file

### Module not found errors
- Run `npm install livekit-server-sdk dotenv`

### Permission denied (Unix/Linux/macOS)
- Run `chmod +x scripts/dispatchAgentCall.js`

## Notes

- Phone numbers without a country code prefix will automatically be prefixed with `+91` (India)
- The room name is generated as `call-{phone_number}` where phone_number is the raw input
- The agent specified by `--agent-name` must be running and configured in your LiveKit setup
