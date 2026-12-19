import { ApiProperty } from '@nestjs/swagger';
import { IsString, Allow, IsOptional } from 'class-validator';

export class SendTemplateDto {

  @ApiProperty()
  @IsString()
    templateId: string;

  @ApiProperty()
  @IsString()
    openId: string;

  @ApiProperty()
  @IsOptional()
  @Allow()
    data:any;
}