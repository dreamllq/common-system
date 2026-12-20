import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Resource } from 'src/resources/resource.entity';
import { User } from 'src/users/user.entity';
import { IamGrantRule } from 'src/iam/authz/iam-grant-rule.entity';
import type { Conditions } from 'src/iam/authz/abac/conditions';
import type { DataScope } from 'src/iam/authz/abac/scope';
import { IamSystem } from 'src/iam/authz/system/iam-system.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity()
export class Role {
  @ApiProperty({ description: '角色id' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '角色名称' })
  @Column({
    nullable: false,
    unique: true,
  })
  name: string;

  @ApiProperty({ description: '角色描述' })
  @Column()
  desc: string;

  @ApiProperty({
    description: '资源列表',
    type: [Resource],
  })
  @ManyToMany(() => Resource)
  @JoinTable()
  resources: Resource[];

  @ApiPropertyOptional({
    description:
      '角色级访问条件（访问时段、来源网络、来源系统），对该角色的所有授权生效',
  })
  @Column({ type: 'json', nullable: true })
  conditions: Conditions | null;

  @ApiPropertyOptional({
    description:
      '数据范围：all 全部，custom 自定义部门，dept 本部门，dept_and_below 本部门及以下，self 仅本人',
  })
  @Column({ type: 'json', nullable: true })
  scope: DataScope | null;

  @ApiPropertyOptional({ type: () => IamSystem, nullable: true, description: '角色所属的系统；为空时对所有系统生效' })
  @ManyToOne(() => IamSystem, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'systemId' })
    system: IamSystem | null;

  @ApiPropertyOptional({ type: () => [IamGrantRule] })
  @OneToMany(() => IamGrantRule, (rule) => rule.role)
  rules: IamGrantRule[];

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User)
  @JoinColumn()
  creator: User;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
