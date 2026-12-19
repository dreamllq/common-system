import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class WeixinPayCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    name: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    mchid: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    partnerKey:string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    pfx: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    notifyUrl: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    spbillCreateIp:string;
}