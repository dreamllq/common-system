import { IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class WeixinPayUpdateDto {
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
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    pfx?: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    notifyUrl: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    spbillCreateIp:string;
}