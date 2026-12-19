import { IsString, IsOptional, IsNumber, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ToBoolean } from 'src/common/decorators/transforms.decorator';

export class AddressUpdateSessionDto {

  @ApiProperty()
  @IsOptional()
  @IsString()
    name:string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    mobile: string;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    country: number;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    province: number;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    city: number;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    region: number;
  @ApiProperty()
  @IsOptional()
  @IsString()
    address:string;
  @ApiProperty()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    isDefault: boolean;
}