import { ApiProperty } from '@nestjs/swagger';
import { ChatMessageTypeEnum } from '../chat-message.type';
import { IsString, IsOptional } from 'class-validator';

export class ChatMessageCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    id: string;
  @ApiProperty({
    enum: ChatMessageTypeEnum,
    enumName: 'ChatMessageTypeEnum' 
  })
    type: ChatMessageTypeEnum;
  @ApiProperty()
  @IsOptional()
  @IsString()
    content: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    contactsId: string;
}