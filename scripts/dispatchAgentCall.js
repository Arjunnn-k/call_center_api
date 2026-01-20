#!/usr/bin/env node
/**
 * Dispatch an agent with metadata - agent will create the SIP call.
 * This is equivalent to: lk dispatch create --metadata '{...}'
 */

const { AccessToken, AgentDispatchClient } = require('livekit-server-sdk');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

/**
 * Dispatch an agent with metadata. The agent will create the SIP participant.
 *
 * This is equivalent to:
 * lk dispatch create --agent-name outbound-caller --metadata '{...}'
 *
 * @param {Object} options - Call options
 * @param {string} options.phoneNumber - Phone number to call
 * @param {string} options.name - Customer name
 * @param {string} options.gender - Customer gender
 * @param {string} options.model - Vehicle model
 * @param {string} options.price - Vehicle price
 * @param {string} options.cityName - City name
 * @param {number} options.conversationId - Conversation type ID (0: sales, 1: survey, etc.)
 */
async function dispatchAgentCall({
  phoneNumber,
  name = 'Customer',
  gender = 'male',
  model = 'Honda Shine',
  price = '₹85000',
  cityName = 'Gurgaon',
  conversationId = 0,
}) {
  // Load environment variables from .env file
  const scriptDir = __dirname;
  const projectRoot = path.dirname(scriptDir);
  const envPath = path.join(projectRoot, '.env');

  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  } else {
    console.warn(`Warning: .env file not found at ${envPath}`);
  }

  // Get LiveKit credentials from environment
  const livekitUrl = process.env.LIVEKIT_WS_URL || process.env.LIVEKIT_URL;
  const livekitApiKey = process.env.LIVEKIT_API_KEY;
  const livekitApiSecret = process.env.LIVEKIT_API_SECRET;

  if (!livekitUrl) {
    throw new Error('LIVEKIT_WS_URL or LIVEKIT_URL must be set in .env file');
  }
  if (!livekitApiKey) {
    throw new Error('LIVEKIT_API_KEY must be set in .env file');
  }
  if (!livekitApiSecret) {
    throw new Error('LIVEKIT_API_SECRET must be set in .env file');
  }

  // Initialize LiveKit Agent Dispatch Client
  const client = new AgentDispatchClient(livekitUrl, livekitApiKey, livekitApiSecret);

  // // Format phone number: remove +91 if present, then attach 1124
  // let cleanPhone = phoneNumber.replace(/^\+91/, '').replace(/^\+/, '');
  // const formattedPhone = `1124${cleanPhone}`;

  // Build metadata - this goes to ctx.job.metadata
  const metadata = {
    phone_number: phoneNumber,
    conversation_id: conversationId,
    dial_info: {
      name: name,
      gender: gender
    },
    vehicle_info: {
      model: model,
      price: price
    },
    city_name: cityName
  };

  const now = new Date();
  const isoTime = now.toISOString().replace(/[^0-9T]/g, '').slice(0, 15); // e.g. 20240612T0915
  const roomName = `call-${phoneNumber}-${isoTime}`;

  console.log('\n' + '='.repeat(60));
  console.log('Dispatching Agent Call');
  console.log('='.repeat(60));
  console.log(`Phone: ${phoneNumber}`);
  console.log(`Customer: ${name} (${gender})`);
  console.log(`Vehicle: ${model} - ${price}`);
  console.log(`City: ${cityName}`);
  console.log(`Conversation ID: ${conversationId} (${conversationId === 0 ? 'Sales' : conversationId === 1 ? 'Survey' : 'Custom'})`);
  console.log(`Room: ${roomName}`);
  console.log('='.repeat(60) + '\n');

  try {
    // Dispatch the agent - metadata goes to ctx.job.metadata
    const dispatch = await client.createDispatch(
      roomName,
      'outbound-caller',
      { metadata: JSON.stringify(metadata) }
    );

    console.log('✓ Agent dispatched successfully!');
    console.log('\nDispatch Details:');
    console.log(`  - Dispatch ID: ${dispatch.id}`);
    console.log(`  - Room: ${dispatch.room}`);
    console.log('\nMetadata sent to agent (ctx.job.metadata):');
    console.log(JSON.stringify(metadata, null, 2));
    console.log('\nNote: The agent will create the SIP participant when it starts.');

    return dispatch;
  } catch (error) {
    console.error(`✗ Error dispatching agent: ${error.message}`);
    throw error;
  }
}

/**
 * Parse command line arguments
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    phoneNumber: null,
    name: 'Customer',
    gender: 'male',
    model: 'Honda Shine',
    price: '₹85000',
    cityName: 'Gurgaon',
    conversationId: 0,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--phone':
        options.phoneNumber = nextArg;
        i++;
        break;
      case '--name':
        options.name = nextArg;
        i++;
        break;
      case '--gender':
        if (nextArg !== 'male' && nextArg !== 'female') {
          console.error('Error: --gender must be either "male" or "female"');
          process.exit(1);
        }
        options.gender = nextArg;
        i++;
        break;
      case '--model':
        options.model = nextArg;
        i++;
        break;
      case '--price':
        options.price = nextArg;
        i++;
        break;
      case '--city':
        options.cityName = nextArg;
        i++;
        break;
      case '--conversation-id':
        options.conversationId = parseInt(nextArg, 10);
        if (isNaN(options.conversationId)) {
          console.error('Error: --conversation-id must be a number');
          process.exit(1);
        }
        i++;
        break;
      case '-h':
        printHelp();
        process.exit(0);
        break;
      default:
        console.error(`Unknown argument: ${arg}`);
        printHelp();
        process.exit(1);
    }
  }

  if (!options.phoneNumber) {
    console.error('Error: --phone is required');
    printHelp();
    process.exit(1);
  }

  return options;
}

/**
 * Print help message
 */
function printHelp() {
  console.log(`
Usage: node dispatchAgentCall.js --phone <phone_number> [options]

Dispatch agent with metadata for AI caller

Required arguments:
  --phone <number>           Phone number to call

Optional arguments:
  --name <name>              Customer name (default: "Customer")
  --gender <gender>          Customer gender: male or female (default: "male")
  --model <model>            Vehicle model (default: "Honda Shine")
  --price <price>            Vehicle price (default: "₹85000")
  --city <city>              City name (default: "Gurgaon")
  --conversation-id <id>     Conversation type: 0=Sales, 1=Survey (default: 0)
  --help, -h                 Show this help message

Examples:
  node dispatchAgentCall.js --phone 9876543210
  node dispatchAgentCall.js --phone 9876543210 --name "John Doe" --gender male
  node dispatchAgentCall.js --phone 9876543210 --model "Royal Enfield" --price "₹200000" --city "Delhi"
  node dispatchAgentCall.js --phone 9876543210 --conversation-id 1
  `);
}

/**
 * Main entry point
 */
async function main() {
  try {
    const options = parseArgs();
    await dispatchAgentCall(options);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

// Export for use as a module
module.exports = { dispatchAgentCall };
