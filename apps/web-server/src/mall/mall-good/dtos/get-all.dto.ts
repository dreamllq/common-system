import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MallGoodGetAllDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    shopId: string;
}