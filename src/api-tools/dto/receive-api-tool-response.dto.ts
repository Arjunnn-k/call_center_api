import { IsString, IsNotEmpty, IsObject, IsOptional } from 'class-validator';

export class ReceiveApiToolResponseDto {
  @IsString()
  @IsNotEmpty()
  callRoomName: string;

  @IsObject()
  @IsNotEmpty()
  data: Record<string, any>;

  @IsString()
  @IsOptional()
  source?: string; // Optional identifier for which API tool sent this
}

