import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChatSessionCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    contactsId: string;
}