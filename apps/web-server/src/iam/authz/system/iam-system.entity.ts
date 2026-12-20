import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SystemKind = 'console' | 'client' | 'external';

export const SYSTEM_KINDS: SystemKind[] = ['console', 'client', 'external'];

@Entity('iam_system')
export class IamSystem {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '系统代码，登录时用它指定目标系统' })
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @ApiProperty({ description: '系统名称' })
  @Column({ type: 'varchar', length: 64 })
  name: string;

  @ApiProperty({
    enum: SYSTEM_KINDS,
    description:
      'console 控制台，client 客户端（小程序、H5），external 接入的外部系统',
  })
  @Column({ type: 'varchar', length: 16 })
  kind: SystemKind;

  @ApiProperty({ description: '描述' })
  @Column({ type: 'varchar', length: 255, default: '' })
  desc: string;

  @ApiProperty({
    description: '是否启用；停用后不能再登录，也不能把账号或角色归入其中',
  })
  @Column({ default: true })
  isActive: boolean;

  @ApiProperty({ description: '内置系统不能删除，控制台也不能停用' })
  @Column({ default: false })
  builtin: boolean;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiPropertyOptional({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
