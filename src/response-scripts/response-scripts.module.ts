import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ResponseScriptsService } from "./response-scripts.service";
import { ResponseScriptsController } from "./response-scripts.controller";
import {
  ResponseScripts,
  ResponseScriptsSchema,
} from "../entities/response-scripts.entity";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ResponseScripts.name, schema: ResponseScriptsSchema },
    ]),
  ],
  controllers: [ResponseScriptsController],
  providers: [ResponseScriptsService],
  exports: [ResponseScriptsService],
})
export class ResponseScriptsModule {}

