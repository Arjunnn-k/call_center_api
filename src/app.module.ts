import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ContactsModule } from './contacts/contacts.module';
import { CallsModule } from './calls/calls.module';
import { CallQueueModule } from './call-queue/call-queue.module';
import { ConversationsModule } from './conversations/conversations.module';
import { ConversationTemplatesModule } from './conversation-templates/conversation-templates.module';
import { ResponseTemplatesModule } from './response-templates/response-templates.module';
import { CallTrackingModule } from './call-tracking/call-tracking.module';
import { SipTrunksModule } from './sip-trunks/sip-trunks.module';
import { AppSettingsModule } from './app-settings/app-settings.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AgentInstructionsModule } from './agent-instructions/agent-instructions.module';
import { ResponseScriptsModule } from './response-scripts/response-scripts.module';
import { ConversationScenariosModule } from './conversation-scenarios/conversation-scenarios.module';
import { ConversationFlowModule } from './conversation-flow/conversation-flow.module';
import { ImportantRulesModule } from './important-rules/important-rules.module';
import { ApiToolsModule } from './api-tools/api-tools.module';
import { EmergencyTranscriptController } from './emergency-transcript.controller';
import configuration from './config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('database.uri'),
      }),
    }),
    AuthModule,
    UsersModule,
    ContactsModule,
    CallsModule,
    CallQueueModule,
    ConversationsModule,
    ConversationTemplatesModule,
    ResponseTemplatesModule,
    CallTrackingModule,
    SipTrunksModule,
    AppSettingsModule,
    AnalyticsModule,
    AgentInstructionsModule,
    ResponseScriptsModule,
    ConversationScenariosModule,
    ConversationFlowModule,
    ImportantRulesModule,
    ApiToolsModule,
  ],
  controllers: [AppController, EmergencyTranscriptController],
  providers: [AppService],
})
export class AppModule {}
