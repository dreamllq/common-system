import { ApiProperty } from '@nestjs/swagger';
import { MallGoodRelationTypeEnum } from '../mall-good-relation.type';
import { IsString, IsOptional, IsEnum } from 'class-validator';

export class MallGoodRelationGetWidthFilter {
  @ApiProperty()
  @IsOptional()
  @IsString()
    userId: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    goodId: string;
  @ApiProperty({ enum: MallGoodRelationTypeEnum, enumName: 'MallGoodRelationTypeEnum' })
  @IsOptional()
  @IsEnum(MallGoodRelationTypeEnum)
    type: MallGoodRelationTypeEnum;
}