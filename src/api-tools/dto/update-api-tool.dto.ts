import { PartialType } from '@nestjs/mapped-types';
import { CreateApiToolDto } from './create-api-tool.dto';

export class UpdateApiToolDto extends PartialType(CreateApiToolDto) {}
