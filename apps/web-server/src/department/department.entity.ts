import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { User } from 'src/users/user.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('department')
export class Department {
  @ApiProperty({ description: '部门id' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '部门名称' })
  @Column({ type: 'varchar', length: 64 })
  name: string;

  @ApiProperty({ description: '同级排序，小的在前' })
  @Column({ default: 0 })
  sort: number;

  @ApiPropertyOptional({
    description: '所属行政区划代码，用于按区域划分数据范围',
  })
  @Column({ type: 'varchar', length: 12, nullable: true })
  areaCode: string | null;

  @ApiProperty({
    description: '是否启用；停用后不能再把成员或下级部门归入其中',
  })
  @Column({ default: true })
  isActive: boolean;

  @ApiPropertyOptional({
    type: () => Department,
    description: '上级部门，根部门为空',
  })
  @ManyToOne(() => Department, (department) => department.children, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'parentId' })
  parent: Department | null;

  @ApiProperty({ type: () => [Department], description: '下级部门' })
  @OneToMany(() => Department, (department) => department.parent)
  children: Department[];

  @OneToMany(() => User, (user) => user.dept)
  members: User[];

  @ApiPropertyOptional({ description: '成员数，仅部门树接口返回' })
  memberCount?: number;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;

  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
  updateDate: Date;
}
