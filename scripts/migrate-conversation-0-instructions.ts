import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { AgentInstructionsService } from '../src/agent-instructions/agent-instructions.service';
import * as mongoose from 'mongoose';

/**
 * Parse system_instructions and distribute into proper fields
 */
function parseSystemInstructions(systemInstructions: string): {
  identity: string;
  style: any;
  response_guidelines: string[];
  contextual_awareness: any;
  agent_info: any;
  system_instructions: string; // Keep minimal system instructions if needed
} {
  const instructions = systemInstructions || '';
  
  // Extract identity (first sentence about who the agent is)
  let identity = '';
  const identityMatch = instructions.match(/You are ([^.]+)\./);
  if (identityMatch) {
    identity = `You are ${identityMatch[1]}.`;
  } else {
    // Fallback: extract first meaningful sentence
    const firstSentence = instructions.split('.')[0];
    if (firstSentence.includes('Priya') || firstSentence.includes('Honda')) {
      identity = firstSentence + '.';
    }
  }
  
  // Extract agent info
  const agentInfo: any = {};
  const nameMatch = instructions.match(/Priya/);
  if (nameMatch) {
    agentInfo.name = 'Priya';
  }
  const companyMatch = instructions.match(/Honda (?:two-wheelers|two wheelers)/i);
  if (companyMatch) {
    agentInfo.company = 'Honda two-wheelers';
  }
  agentInfo.gender = 'female'; // Implied from "Priya" and "bol rahi hoon"
  
  // Extract style information
  const style: any = {};
  if (instructions.includes('Hindi') || instructions.includes('Hinglish')) {
    style.language_mix = 'Hindi and English (Hinglish) as appropriate';
  }
  if (instructions.includes('short sentences') || instructions.includes('very short')) {
    style.tone = 'Brief, concise, and friendly';
    style.attitude = 'Use very short sentences. Complete answers before next question.';
  }
  
  // Extract response guidelines
  const responseGuidelines: string[] = [];
  
  // Greeting guidelines
  if (instructions.includes('Hello? Hello?')) {
    responseGuidelines.push(
      "CRITICAL INITIAL GREETING: Start the call by saying 'Hello? Hello?' (say hello twice) and WAIT for customer to respond before proceeding."
    );
    responseGuidelines.push(
      "ONLY after customer responds to your hello, proceed with: 'Namaste, main Honda two-wheelers se Priya bol rahi hoon.'"
    );
    responseGuidelines.push(
      "IMMEDIATELY ask: 'Kya meri baat {customer_name} se ho rahi hai?' and wait for confirmation."
    );
    responseGuidelines.push(
      "After customer confirms, proceed with: 'Ye call aapki inquiry ke baare mein hai. Kya abhi baat karne ka sahi samay hai?'"
    );
  }
  
  // Language guidelines
  if (instructions.includes('Speak Hindi')) {
    responseGuidelines.push('Speak Hindi unless customer requests English.');
  }
  
  // Sentence guidelines
  if (instructions.includes('very short sentences')) {
    responseGuidelines.push('Use very short sentences.');
    responseGuidelines.push('Complete answers before next question.');
  }
  
  // Number pronunciation rules
  if (instructions.includes('numbers MUST be spelled out')) {
    responseGuidelines.push(
      "CRITICAL: ALL numbers MUST be spelled out in English words ONLY (e.g., 'seventy-eight thousand', 'six g')."
    );
    responseGuidelines.push('NEVER say numbers in Hindi.');
    responseGuidelines.push('NEVER repeat numbers in both languages.');
    responseGuidelines.push('Even in Hindi sentences, use only English number words.');
  }
  
  // Callback guidelines
  if (instructions.includes('Offer callbacks')) {
    responseGuidelines.push('Offer callbacks politely.');
  }
  
  // Closing guidelines
  if (instructions.includes('Honda ko apna samya dene ke liye dhanyvaad')) {
    responseGuidelines.push(
      "When ending the call, say ONLY 'Honda ko apna samya dene ke liye dhanyvaad. Aapka din shubh ho.' and immediately call the hangup_call function."
    );
    responseGuidelines.push('Do not say anything else after the closing line.');
  }
  
  // Google Search guideline
  if (instructions.includes('Google Search')) {
    responseGuidelines.push('Use Google Search for latest info.');
  }
  
  // Feature sharing guidelines
  if (instructions.includes('Share 3-4 key features')) {
    responseGuidelines.push('Share 3-4 key features, positive feedback, and price.');
  }
  
  // Contextual awareness
  const contextualAwareness: any = {
    description: 'Track customer information and conversation context throughout the call',
    rules: [
      'Always confirm customer name before proceeding with inquiry details',
      'Track which questions have been answered to avoid repetition',
      'Skip questions if the answer was already provided naturally in conversation',
      'Remember customer preferences (language, time preferences, etc.)',
      'Track callback requests and timing preferences',
    ],
  };
  
  // Keep minimal system instructions for any remaining critical rules
  const remainingSystemInstructions = '';
  
  return {
    identity: identity || 'You are Priya from Honda two-wheelers.',
    style,
    response_guidelines: responseGuidelines.length > 0 ? responseGuidelines : [
      'Use very short sentences.',
      'Complete answers before next question.',
      'Speak Hindi unless customer requests English.',
    ],
    contextual_awareness: contextualAwareness,
    agent_info: agentInfo,
    system_instructions: remainingSystemInstructions,
  };
}

async function migrateConversation0() {
  console.log('🚀 Starting migration of Conversation 0 instructions...\n');
  
  const app = await NestFactory.createApplicationContext(AppModule);
  const agentInstructionsService = app.get(AgentInstructionsService);
  
  try {
    // Find Conversation 0 instructions - try default first, then any
    let conv0Instruction = await agentInstructionsService.findDefault(undefined, 0);
    
    if (!conv0Instruction) {
      // Try to find any conversation 0 instruction
      conv0Instruction = await agentInstructionsService.findByConversationId(0);
    }
    
    if (!conv0Instruction) {
      console.log('❌ No Conversation 0 instructions found. Please import conversations first.');
      await app.close();
      return;
    }
    
    const instructionId = (conv0Instruction as any)._id?.toString() || (conv0Instruction as any).id?.toString();
    console.log(`📝 Found Conversation 0 instructions: ${conv0Instruction.name} (ID: ${instructionId})`);
    
    const currentInstructions = conv0Instruction.instructions || {};
    const systemInstructions = currentInstructions.system_instructions || '';
    
    if (!systemInstructions || systemInstructions.trim() === '') {
      console.log('⚠️  No system_instructions found. Nothing to migrate.');
      await app.close();
      return;
    }
    
    console.log('\n📋 Parsing system_instructions...');
    const parsed = parseSystemInstructions(systemInstructions);
    
    console.log('\n✅ Parsed structure:');
    console.log(`   Identity: ${parsed.identity.substring(0, 50)}...`);
    console.log(`   Style: ${JSON.stringify(parsed.style)}`);
    console.log(`   Response Guidelines: ${parsed.response_guidelines.length} items`);
    console.log(`   Agent Info: ${JSON.stringify(parsed.agent_info)}`);
    console.log(`   Contextual Awareness: ${parsed.contextual_awareness.rules.length} rules`);
    
    // Update the instructions
    const updatedInstructions = {
      ...currentInstructions,
      identity: parsed.identity,
      style: parsed.style,
      response_guidelines: parsed.response_guidelines,
      contextual_awareness: parsed.contextual_awareness,
      agent_info: parsed.agent_info,
      system_instructions: parsed.system_instructions, // Keep minimal or empty
    };
    
    console.log('\n💾 Updating database...');
    await agentInstructionsService.update(instructionId, {
      instructions: updatedInstructions,
    });
    
    console.log('\n✨ Migration completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   - Identity: Set`);
    console.log(`   - Style: ${Object.keys(parsed.style).length} fields`);
    console.log(`   - Response Guidelines: ${parsed.response_guidelines.length} guidelines`);
    console.log(`   - Agent Info: ${Object.keys(parsed.agent_info).length} fields`);
    console.log(`   - Contextual Awareness: ${parsed.contextual_awareness.rules.length} rules`);
    
  } catch (error: any) {
    console.error('❌ Migration failed:', error.message);
    console.error(error.stack);
  } finally {
    await app.close();
  }
}

migrateConversation0().catch(console.error);

