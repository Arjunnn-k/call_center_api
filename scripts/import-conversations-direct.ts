import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module";
import { AgentInstructionsService } from "../src/agent-instructions/agent-instructions.service";
import { ResponseScriptsService } from "../src/response-scripts/response-scripts.service";
import { ConversationFlowService } from "../src/conversation-flow/conversation-flow.service";
import { ImportantRulesService } from "../src/important-rules/important-rules.service";
import { ConversationScenariosService } from "../src/conversation-scenarios/conversation-scenarios.service";
import { Model } from "mongoose";
import { getModelToken } from "@nestjs/mongoose";
import { Brand } from "../src/entities/brand.entity";
import * as fs from "fs";
import * as path from "path";

interface ConversationData {
  instructions?: string;
  identity?: string;
  style?: any;
  response_guidelines?: string[];
  response_guidance?: any;
  contextual_awareness?: any;
  agent_info?: any;
  dial_info?: any;
  vehicle_info?: any;
  intent_responses?: any;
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

async function importConversation(
  conversationId: number,
  conversationPath: string,
  brandId: string,
  services: any
) {
  console.log(`\n📥 Importing conversation_${conversationId}.json...`);

  // Read main conversation file
  const conversationData: ConversationData = JSON.parse(
    fs.readFileSync(conversationPath, "utf-8")
  );

  // Read additional files if they exist
  const dataDir = path.dirname(conversationPath);
  const baseDir = path.dirname(dataDir);

  let agentInstructionsData: AgentInstructionsData = {};
  let responseScriptsData: ResponseScriptsData = {};
  let scenariosData: ConversationScenariosData = {};

  const instructionsPath = path.join(
    baseDir,
    "data",
    "agent_instructions.json"
  );
  const scriptsPath = path.join(baseDir, "data", "agent_response_scripts.json");
  const scenariosPath = path.join(
    baseDir,
    "data",
    "conversation_scenarios.json"
  );

  if (fs.existsSync(instructionsPath)) {
    agentInstructionsData = JSON.parse(
      fs.readFileSync(instructionsPath, "utf-8")
    );
  }

  if (fs.existsSync(scriptsPath)) {
    responseScriptsData = JSON.parse(fs.readFileSync(scriptsPath, "utf-8"));
  }

  if (fs.existsSync(scenariosPath)) {
    scenariosData = JSON.parse(fs.readFileSync(scenariosPath, "utf-8"));
  }

  // 1. Import Agent Instructions
  if (
    conversationData.instructions ||
    conversationData.identity ||
    agentInstructionsData.instructions_template
  ) {
    const instructions = {
      name: `Conversation ${conversationId} - Instructions`,
      description: `Agent instructions for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      instructions: {
        // From conversation_0.json format
        system_instructions:
          conversationData.instructions ||
          agentInstructionsData.instructions_template ||
          "",
        variables: agentInstructionsData.variables || {},
        // From conversation_1.json format
        identity: conversationData.identity || "",
        style: conversationData.style || {},
        response_guidelines: conversationData.response_guidelines || [],
        contextual_awareness: conversationData.contextual_awareness || {},
        agent_info: conversationData.agent_info || {},
        dial_info: conversationData.dial_info || {},
        vehicle_info: conversationData.vehicle_info || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result =
        await services.agentInstructionsService.create(instructions);
      console.log(
        `✅ Imported Agent Instructions (ID: ${result._id || result.id})`
      );
    } catch (error: any) {
      console.error(`❌ Failed to import Agent Instructions:`, error.message);
    }
  }

  // 2. Import Response Scripts
  if (
    conversationData.response_guidance ||
    responseScriptsData.agent_response_scripts
  ) {
    const scripts = {
      name: `Conversation ${conversationId} - Response Scripts`,
      description: `Response scripts for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      scripts: {
        response_guidance: conversationData.response_guidance || {},
        agent_response_scripts:
          responseScriptsData.agent_response_scripts || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await services.responseScriptsService.create(scripts);
      console.log(
        `✅ Imported Response Scripts (ID: ${result._id || result.id})`
      );
    } catch (error: any) {
      console.error(`❌ Failed to import Response Scripts:`, error.message);
    }
  }

  // 3. Import Conversation Flow
  if (
    conversationData.intent_responses ||
    conversationData.task_and_goals ||
    conversationData.conversation_flow_guidance
  ) {
    const flowData = {
      name: `Conversation ${conversationId} - Flow`,
      description: `Conversation flow for conversation ${conversationId}`,
      conversationId: conversationId,
      brand: brandId,
      flowData: {
        // From conversation_0.json format
        intent_responses: conversationData.intent_responses || {},
        conversation_flow_guidance:
          conversationData.conversation_flow_guidance || {},
        // From conversation_1.json format - task_and_goals contains the full flow structure
        task_and_goals: conversationData.task_and_goals || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await services.conversationFlowService.create(flowData);
      console.log(
        `✅ Imported Conversation Flow (ID: ${result._id || result.id})`
      );
    } catch (error: any) {
      console.error(`❌ Failed to import Conversation Flow:`, error.message);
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
        number_pronunciation_rules:
          conversationData.number_pronunciation_rules || {},
        timeout_handling: conversationData.timeout_handling || {},
        error_handling: conversationData.error_handling || {},
        interruption_handlers: conversationData.interruption_handlers || {},
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result = await services.importantRulesService.create(rules);
      console.log(
        `✅ Imported Important Rules (ID: ${result._id || result.id})`
      );
    } catch (error: any) {
      console.error(`❌ Failed to import Important Rules:`, error.message);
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
        scenarios:
          conversationData.conversation_scenarios ||
          scenariosData.scenarios ||
          [],
      },
      isActive: true,
      isDefault: conversationId === 0,
    };

    try {
      const result =
        await services.conversationScenariosService.create(scenarios);
      console.log(
        `✅ Imported Conversation Scenarios (ID: ${result._id || result.id})`
      );
    } catch (error: any) {
      console.error(
        `❌ Failed to import Conversation Scenarios:`,
        error.message
      );
    }
  }
}

async function getOrCreateDefaultBrand(
  brandModel: Model<Brand>
): Promise<string> {
  // Check if default brand already exists
  let defaultBrand = await brandModel.findOne({ name: "Default Brand" });

  if (!defaultBrand) {
    // Create default brand
    defaultBrand = new brandModel({
      name: "Default Brand",
      description: "Default brand for testing and development",
      settings: {
        timezone: "Asia/Kolkata",
        businessHours: { start: "09:00", end: "18:00" },
        callSettings: {
          maxCallDuration: 30,
          retryAttempts: 3,
          callInterval: 5,
        },
      },
    });

    await defaultBrand.save();
    console.log(`✅ Created default brand with ID: ${defaultBrand._id}`);
  } else {
    console.log(`✅ Using existing default brand with ID: ${defaultBrand._id}`);
  }

  return defaultBrand._id.toString();
}

async function main() {
  const conversationClientPath =
    process.argv[2] || path.join(__dirname, "../../91w_aicallcenter_client");
  let brandId = process.argv[3] || "";

  console.log("🚀 Starting conversation import...");
  console.log(`📁 Conversation client path: ${conversationClientPath}`);
  console.log(`🏢 Brand ID: ${brandId || "(will use/create default brand)"}`);

  // Initialize NestJS app to get services
  const app = await NestFactory.createApplicationContext(AppModule);

  // Get or create default brand if brandId is not provided
  if (!brandId) {
    const brandModel = app.get<Model<Brand>>(getModelToken(Brand.name));
    brandId = await getOrCreateDefaultBrand(brandModel);
    console.log(`🏢 Using brand ID: ${brandId}`);
  }

  const services = {
    agentInstructionsService: app.get(AgentInstructionsService),
    responseScriptsService: app.get(ResponseScriptsService),
    conversationFlowService: app.get(ConversationFlowService),
    importantRulesService: app.get(ImportantRulesService),
    conversationScenariosService: app.get(ConversationScenariosService),
  };

  // Import conversation_0.json
  const conversation0Path = path.join(
    conversationClientPath,
    "conversation_0.json"
  );
  if (fs.existsSync(conversation0Path)) {
    await importConversation(0, conversation0Path, brandId, services);
  } else {
    console.log(`⚠️  conversation_0.json not found at ${conversation0Path}`);
  }

  // Import conversation_1.json
  const conversation1Path = path.join(
    conversationClientPath,
    "conversation_1.json"
  );
  if (fs.existsSync(conversation1Path)) {
    await importConversation(1, conversation1Path, brandId, services);
  } else {
    console.log(`⚠️  conversation_1.json not found at ${conversation1Path}`);
  }

  await app.close();
  console.log("\n✨ Import completed!");
}

main().catch(console.error);
