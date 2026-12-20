import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class WeixinPayCenterGetPayParamsDto {
  @ApiProperty({ description: '商品描述' })
  @IsString()
  @IsNotEmpty()
    description: string;

  @ApiProperty({ description: '商户内部订单号' })
  @IsString()
  @IsNotEmpty()
    out_trade_no: string;

  @ApiProperty({ description: '订单金额，单位为分' })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
    total: number;

  @ApiProperty({ description: '付款用户的 openid' })
  @IsString()
  @IsNotEmpty()
    openid: string;

  @ApiPropertyOptional({ description: '支付通知地址，缺省使用商户配置的通知地址' })
  @IsOptional()
  @IsString()
    notify_url?: string;

  @ApiPropertyOptional({ description: '随通知原样返回的附加数据' })
  @IsOptional()
  @IsString()
    attach?: string;
}
