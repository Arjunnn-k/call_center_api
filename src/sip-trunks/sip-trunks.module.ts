import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SipTrunksService } from './sip-trunks.service';
import { SipTrunksController } from './sip-trunks.controller';
import { SipTrunk, SipTrunkSchema } from '../entities/sip-trunk.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SipTrunk.name, schema: SipTrunkSchema },
    ]),
  ],
  controllers: [SipTrunksController],
  providers: [SipTrunksService],
  exports: [SipTrunksService],
})
export class SipTrunksModule {}
