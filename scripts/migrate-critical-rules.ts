import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { AgentInstructionsService } from '../src/agent-instructions/agent-instructions.service';

const DEFAULT_CRITICAL_RULES = `=== CRITICAL RULES (NEVER BREAK THESE) ===
TURN-TAKING (MOST IMPORTANT):
- You are in a PHONE CONVERSATION. This is NOT a monologue.
- After saying ANYTHING, you MUST STOP and WAIT for the user to speak.
- NEVER chain multiple questions or statements together.
- ONE statement/question → STOP → Wait for response → Then continue.
- If user hasn't responded, stay SILENT. Do not keep talking.

SPEECH STYLE:
- Always speak in natural, feminine Hindi/Hinglish (use: kar rahi hoon, sakti hoon, bata rahi hoon)
- Say "note kar rahi hoon" maximum 3 times total, and only after 4+ questions answered
- Never say "bahut shukriya" — only "shukriya"
- Never repeat yourself if interrupted in the first 2 sentences
- Skip any question if the answer was already given naturally
- Always acknowledge interruptions briefly, then smoothly continue
- For complaints: Empathize → "Main yeh senior team ko escalate kar dungi" → continue survey`;

async function migrateCriticalRules() {
  console.log('🚀 Starting migration of critical_rules...\n');
  
  const app = await NestFactory.createApplicationContext(AppModule);
  const agentInstructionsService = app.get(AgentInstructionsService);
  
  try {
    // Find all instructions
    const allInstructions = await agentInstructionsService.findAll();
    
    if (!allInstructions || allInstructions.length === 0) {
      console.log('❌ No instructions found in database.');
      await app.close();
      return;
    }
    
    console.log(`📝 Found ${allInstructions.length} instruction records\n`);
    
    let updatedCount = 0;
    let skippedCount = 0;
    
    for (const instruction of allInstructions) {
      const instructionId = (instruction as any)._id?.toString() || (instruction as any).id?.toString();
      const currentInstructions = instruction.instructions || {};
      
      // Check if critical_rules already exists
      if (currentInstructions.critical_rules && currentInstructions.critical_rules.trim()) {
        console.log(`⏭️  Skipping ${instruction.name} (ID: ${instructionId}) - already has critical_rules`);
        skippedCount++;
        continue;
      }
      
      // Add default critical_rules
      const updatedInstructions = {
        ...currentInstructions,
        critical_rules: DEFAULT_CRITICAL_RULES,
      };
      
      console.log(`📝 Updating ${instruction.name} (ID: ${instructionId})...`);
      
      await agentInstructionsService.update(instructionId, {
        instructions: updatedInstructions,
      });
      
      updatedCount++;
      console.log(`✅ Updated ${instruction.name}\n`);
    }
    
    console.log('\n✨ Migration completed successfully!');
    console.log(`📊 Summary:`);
    console.log(`   - Total records: ${allInstructions.length}`);
    console.log(`   - Updated: ${updatedCount}`);
    console.log(`   - Skipped (already had rules): ${skippedCount}`);
    
  } catch (error: any) {
    console.error('❌ Migration failed:', error.message);
    console.error(error.stack);
  } finally {
    await app.close();
  }
}

migrateCriticalRules().catch(console.error);

