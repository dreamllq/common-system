import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FindDirectionEnum } from '../chat-message.type';
import { IsString, IsOptional, IsEnum } from 'class-validator';

export class ChatMessageGetDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    contactsId: string;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    fromId: string;
  @ApiProperty({ enum: FindDirectionEnum })
  @IsOptional()
  @IsEnum(FindDirectionEnum)
    direction: FindDirectionEnum;
}