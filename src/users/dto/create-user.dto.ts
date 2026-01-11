import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  IsOptional,
  IsEnum,
  IsObject,
} from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsEnum(['admin', 'agent', 'manager'])
  role?: string;

  @IsOptional()
  @IsObject()
  profile?: {
    phone?: string;
    avatar?: string;
    department?: string;
  };

  @IsOptional()
  @IsObject()
  preferences?: {
    notifications?: boolean;
    theme?: string;
    language?: string;
  };
}
