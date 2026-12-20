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
  @ApiPropertyOptional({ description: 'API v2 密钥，已不再使用' })
    partnerKey:string;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ description: 'API v2 商户证书，已不再使用' })
    pfx?: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    notifyUrl: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ description: 'API v2 终端 IP，已不再使用' })
    spbillCreateIp:string;
  @ApiProperty({ description: 'APIv3 密钥，32 个字符' })
  @IsOptional()
  @IsString()
    apiV3Key: string;
  @ApiProperty({ description: '商户 API 证书序列号' })
  @IsOptional()
  @IsString()
    serialNo: string;
  @ApiProperty({ description: '商户 API 私钥 apiclient_key.pem 的文件 id' })
  @IsOptional()
  @IsString()
    privateKey: string;
  @ApiProperty({ description: '微信支付公钥 ID 或平台证书序列号' })
  @IsOptional()
  @IsString()
    platformSerial: string;
  @ApiProperty({ description: '微信支付公钥或平台证书公钥 pem 文件的文件 id' })
  @IsOptional()
  @IsString()
    platformPublicKey: string;
}