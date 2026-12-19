import { ApiProperty } from '@nestjs/swagger';
import { MallGoodRelationTypeEnum } from '../mall-good-relation.type';
import { IsString, IsOptional, IsEnum } from 'class-validator';

export class MallGoodRelationCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    goodId: string;
  @ApiProperty({ enum: MallGoodRelationTypeEnum })
  @IsOptional()
  @IsEnum(MallGoodRelationTypeEnum)
    type: MallGoodRelationTypeEnum;
}