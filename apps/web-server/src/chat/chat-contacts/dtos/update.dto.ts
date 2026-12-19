import { ApiProperty } from '@nestjs/swagger';
import { ChatContactsTypeEnum } from '../chat-contacts.type';
import { IsEnum, IsOptional } from 'class-validator';

export class ChatContactsUpdateDto {
  @ApiProperty({ enum: ChatContactsTypeEnum })
  @IsOptional()
  @IsEnum(ChatContactsTypeEnum)
    status: ChatContactsTypeEnum;
}