import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from 'src/users/user.entity';

export type IdentityProviders = 'wechat' | 'qq' | 'dingtalk' | 'feishu';

@Entity('iam_identity')
@Unique(['provider', 'openId'])
export class IamIdentity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '本系统账号id' })
  @Column({ type: 'varchar', length: 36 })
  userId: string;

  @ApiProperty({
    description:
      '第三方平台：wechat 微信开放平台网站应用，qq，dingtalk 钉钉，feishu 飞书',
  })
  @Column({ type: 'varchar', length: 32 })
  provider: IdentityProviders;

  @ApiProperty({
    description:
      '第三方账号在该应用下的唯一标识；有 unionId 的平台优先用 unionId',
  })
  @Column({ type: 'varchar', length: 128 })
  @Index()
  openId: string;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 128, nullable: true })
  unionId: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  nickname: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  avatar: string | null;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, (user) => user.identities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiPropertyOptional({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
