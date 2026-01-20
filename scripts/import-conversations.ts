import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:6011/api';
const API_TOKEN = process.env.API_TOKEN || '';

interface ConversationData {
  instructions?: string;
  intent_responses?: any;
  response_guidance?: any;
  task_and_goals?: any;
  conversation_flow_guidance?: any;
  number_pronunciation_rules?: any;
  timeout_handling?: any;
  error_handling?: any;
  interruption_handlers?: any;
  conversation_scenarios?: any;
}

interface AgentInstructionsData {
  instructions_template?: string;
  variables?: any;
}

interface ResponseScriptsData {
  agent_response_scripts?: any;
}

interface ConversationScenariosData {
  scenarios?: any;
}

async function makeRequest(endpoint: string, method: 'GET' | 'POST' | 'PATCH' = 'POST', data?: any) {
  try {
    const config: any = {
      method,
      url: `${API_BASE_URL}${endpoint}`,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (API_TOKEN) {
      config.headers['Authorization'] = `Bearer ${API_TOKEN}`;
    }

    if (data) {
      config.data = data;
    }

    const response = await axios(config);
    return response.data;
  } catch (error: any) {
    if (error.response) {
      console.error(`Error ${method} ${endpoint}:`, error.response.status, error.response.data);
    } else {
      console.error(`Error ${method} ${endpoint}:`, error.message);
    }
    throw error;
  }
}

async function importConversation(conversationId: number, conversationPath: string, brandId: string = '') {
  console.log(`\n📥 Importing conversation_${conversationId}.json...`);

  // Read main conversation file
  const conversationData: ConversationData = JSON.parse(
    fs.readFileSync(conversationPath, 'utf-8')
  );

  // Read additional files if they exist
  const dataDir = path.dirname(conversationPath);
  const baseDir = path.dirname(dataDir);
  
  let agentInstructionsData: AgentInstructionsData = {};
  let responseScriptsData: ResponseScriptsData = {};
  let scenariosData: ConversationScenariosData = {};

  const instructionsPath = path.join(baseDir, 'data', 'agent_instructions.json');
  const scriptsPath = path.join(baseDir, 'data', 'agent_response_scripts.json');
  const scenariosPath = path.join(baseDir, 'data', 'conversation_scenarios.json');

  if (fs.existsSync(instructionsPath)) {
    agentInstructionsData = JSON.parse(fs.readFileSync(instructionsPath, 'utf-8'));
  }

  if (fs.existsSync(scriptsPath)) {
    responseScriptsData = JSON.parse(fs.readFileSync(scriptsPath, 'utf-8'));
  }

  if (fs.existsSync(scenariosPath)) {
    scenariosData = JSON.parse(fs.readFileSync(scenariosPath, 'utf-8'));
  }

  // 1. Import Agent Instructions
  if (conversationData.instructions || agentInstructionsData.instructions_template) {
    const instructions = {
      name: `Conversation ${conversationId} - Instructions`,
      description: `Agent instructions for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      instructions: {
        system_instructions: conversationData.instructions || agentInstructionsData.instructions_template || '',
        variables: agentInstructionsData.variables || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await makeRequest('/agent-instructions', 'POST', instructions);
      console.log(`✅ Imported Agent Instructions (ID: ${result._id || result.id})`);
    } catch (error) {
      console.error(`❌ Failed to import Agent Instructions:`, error);
    }
  }

  // 2. Import Response Scripts
  if (conversationData.response_guidance || responseScriptsData.agent_response_scripts) {
    const scripts = {
      name: `Conversation ${conversationId} - Response Scripts`,
      description: `Response scripts for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      scripts: {
        response_guidance: conversationData.response_guidance || {},
        agent_response_scripts: responseScriptsData.agent_response_scripts || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await makeRequest('/response-scripts', 'POST', scripts);
      console.log(`✅ Imported Response Scripts (ID: ${result._id || result.id})`);
    } catch (error) {
      console.error(`❌ Failed to import Response Scripts:`, error);
    }
  }

  // 3. Import Conversation Flow
  if (conversationData.intent_responses || conversationData.task_and_goals || conversationData.conversation_flow_guidance) {
    const flowData = {
      name: `Conversation ${conversationId} - Flow`,
      description: `Conversation flow for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      flowData: {
        intent_responses: conversationData.intent_responses || {},
        task_and_goals: conversationData.task_and_goals || {},
        conversation_flow_guidance: conversationData.conversation_flow_guidance || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await makeRequest('/conversation-flow', 'POST', flowData);
      console.log(`✅ Imported Conversation Flow (ID: ${result._id || result.id})`);
    } catch (error) {
      console.error(`❌ Failed to import Conversation Flow:`, error);
    }
  }

  // 4. Import Important Rules
  if (
    conversationData.number_pronunciation_rules ||
    conversationData.timeout_handling ||
    conversationData.error_handling ||
    conversationData.interruption_handlers
  ) {
    const rules = {
      name: `Conversation ${conversationId} - Important Rules`,
      description: `Important rules for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      rules: {
        number_pronunciation_rules: conversationData.number_pronunciation_rules || {},
        timeout_handling: conversationData.timeout_handling || {},
        error_handling: conversationData.error_handling || {},
        interruption_handlers: conversationData.interruption_handlers || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await makeRequest('/important-rules', 'POST', rules);
      console.log(`✅ Imported Important Rules (ID: ${result._id || result.id})`);
    } catch (error) {
      console.error(`❌ Failed to import Important Rules:`, error);
    }
  }

  // 5. Import Conversation Scenarios
  if (conversationData.conversation_scenarios || scenariosData.scenarios) {
    const scenarios = {
      name: `Conversation ${conversationId} - Scenarios`,
      description: `Conversation scenarios for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      scenarios: {
        scenarios: conversationData.conversation_scenarios || scenariosData.scenarios || [],
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await makeRequest('/conversation-scenarios', 'POST', scenarios);
      console.log(`✅ Imported Conversation Scenarios (ID: ${result._id || result.id})`);
    } catch (error) {
      console.error(`❌ Failed to import Conversation Scenarios:`, error);
    }
  }
}

async function main() {
  const conversationClientPath = process.argv[2] || path.join(__dirname, '../../91w_aicallcenter_client');
  const brandId = process.argv[3] || '';

  console.log('🚀 Starting conversation import...');
  console.log(`📁 Conversation client path: ${conversationClientPath}`);
  console.log(`🏢 Brand ID: ${brandId || '(not specified)'}`);

  // Import conversation_0.json
  const conversation0Path = path.join(conversationClientPath, 'conversation_0.json');
  if (fs.existsSync(conversation0Path)) {
    await importConversation(0, conversation0Path, brandId);
  } else {
    console.log(`⚠️  conversation_0.json not found at ${conversation0Path}`);
  }

  // Import conversation_1.json
  const conversation1Path = path.join(conversationClientPath, 'conversation_1.json');
  if (fs.existsSync(conversation1Path)) {
    await importConversation(1, conversation1Path, brandId);
  } else {
    console.log(`⚠️  conversation_1.json not found at ${conversation1Path}`);
  }

  console.log('\n✨ Import completed!');
}

main().catch(console.error);

