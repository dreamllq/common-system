import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChatContactsCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    contactsId: string;
}