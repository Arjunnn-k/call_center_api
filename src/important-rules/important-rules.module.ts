import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ImportantRulesService } from "./important-rules.service";
import { ImportantRulesController } from "./important-rules.controller";
import {
  ImportantRules,
  ImportantRulesSchema,
} from "../entities/important-rules.entity";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ImportantRules.name, schema: ImportantRulesSchema },
    ]),
  ],
  controllers: [ImportantRulesController],
  providers: [ImportantRulesService],
  exports: [ImportantRulesService],
})
export class ImportantRulesModule {}

