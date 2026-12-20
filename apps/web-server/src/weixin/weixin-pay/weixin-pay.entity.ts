import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity()
export class WeixinPay {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @ApiProperty()
  @Column()
    name: string;

  @ApiProperty()
  @Column()
    mchid: string;

  @ApiPropertyOptional({ description: 'API v2 密钥，已不再使用' })
  @Column({ nullable: true })
    partnerKey?: string;

  @ApiPropertyOptional({ description: 'API v2 商户证书，已不再使用' })
  @Column({ nullable: true })
    pfx?: string;

  @ApiProperty()
  @Column()
    notifyUrl: string;

  @ApiPropertyOptional({ description: 'API v2 终端 IP，已不再使用' })
  @Column({ nullable: true })
    spbillCreateIp?: string;

  @ApiProperty({ description: 'APIv3 密钥，32 个字符' })
  @Column({ nullable: true })
    apiV3Key?: string;

  @ApiProperty({ description: '商户 API 证书序列号' })
  @Column({ nullable: true })
    serialNo?: string;

  @ApiProperty({ description: '商户 API 私钥 apiclient_key.pem 的文件 id' })
  @Column({ nullable: true })
    privateKey?: string;

  @ApiProperty({ description: '微信支付公钥 ID 或平台证书序列号' })
  @Column({ nullable: true })
    platformSerial?: string;

  @ApiProperty({ description: '微信支付公钥或平台证书公钥 pem 文件的文件 id' })
  @Column({ nullable: true })
    platformPublicKey?: string;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
    createDate: Date;

  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
    updateDate: Date;
}
