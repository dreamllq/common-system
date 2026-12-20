import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  IDENTITY_PROVIDERS,
  type IdentityProviderKind,
  type ProviderEndpoints,
} from './identity-provider';

@Entity('iam_identity_provider')
export class IamIdentityProvider {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ enum: IDENTITY_PROVIDERS })
  @Column({ type: 'varchar', length: 32, unique: true })
  provider: IdentityProviderKind;

  @ApiProperty({ description: '显示在登录按钮上的名字' })
  @Column({ type: 'varchar', length: 64 })
  name: string;

  @ApiProperty({ description: '停用后登录按钮消失，授权地址与回调一律拒绝' })
  @Column({ default: false })
  enabled: boolean;

  @ApiProperty({ description: 'AppID / ClientID / AppKey' })
  @Column({ type: 'varchar', length: 255, default: '' })
  clientId: string;

  @ApiPropertyOptional({
    writeOnly: true,
    description: 'AppSecret / ClientSecret；不回显，留空表示不改',
  })
  @Column({ type: 'varchar', length: 255, default: '' })
  clientSecret: string;

  @ApiProperty({ description: '申请的权限范围，留空用各平台的缺省值' })
  @Column({ type: 'varchar', length: 255, default: '' })
  scopes: string;

  @ApiProperty({
    description: '第一次见到的第三方账号是否自动注册为本系统账号',
  })
  @Column({ default: false })
  autoRegister: boolean;

  @ApiProperty({
    description:
      '回调地址；留空时按服务的协议与主机自动生成 /api/auth/identity/<provider>/callback',
  })
  @Column({ type: 'varchar', length: 500, default: '' })
  redirectUri: string;

  @ApiPropertyOptional({
    type: Object,
    description: '覆盖各平台的接口地址，只在对接测试环境时使用',
  })
  @Column({ type: 'json', nullable: true })
  endpoints: Partial<ProviderEndpoints> | null;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiPropertyOptional({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
