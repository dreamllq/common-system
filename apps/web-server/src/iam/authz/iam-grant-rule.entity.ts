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
import { Resource } from 'src/resources/resource.entity';
import { Role } from 'src/roles/role.entity';
import type { Conditions } from './abac/conditions';
import type { DataScope } from './abac/scope';

@Entity('iam_grant_rule')
@Unique(['roleId', 'resourceId'])
export class IamGrantRule {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '角色id' })
  @Column({ type: 'varchar', length: 36 })
  roleId: string;

  @ApiProperty({ description: '资源id' })
  @Index()
  @Column({ type: 'varchar', length: 36 })
  resourceId: string;

  @ApiPropertyOptional({
    description:
      '授权级条件，按维度覆盖角色级条件；某个维度传 null 表示该维度不限制',
  })
  @Column({ type: 'json', nullable: true })
  conditions: Conditions | null;

  @ApiPropertyOptional({
    description: '授权级数据范围，整体替换角色级数据范围',
  })
  @Column({ type: 'json', nullable: true })
  scope: DataScope | null;

  @ApiProperty({ type: () => Role })
  @ManyToOne(() => Role, (role) => role.rules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roleId' })
  role: Role;

  @ApiProperty({ type: () => Resource })
  @ManyToOne(() => Resource, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'resourceId' })
  resource: Resource;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
