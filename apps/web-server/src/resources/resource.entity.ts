import { ApiProperty } from '@nestjs/swagger';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type PermissionSource = 'code' | 'manual';

@Entity()
export class Resource {
  @ApiProperty({ description: '资源id' })
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @ApiProperty({ description: '资源名称' })
  @Column({
    nullable: false,
    unique: true 
  })
    name: string;

  @ApiProperty({ description: '资源key' })
  @Column({
    nullable: false,
    unique: true 
  })
    key:string;

  @ApiProperty({ description: '资源描述' })
  @Column({ default: '' })
    desc: string;

  @ApiPropertyOptional({ description: '权限键所属模块，即 key 的前缀' })
  @Column({ type: 'varchar', length: 32, nullable: true })
    module: string | null;

  @ApiPropertyOptional({ enum: ['code', 'manual'], description: 'code 表示由代码中的权限声明自动登记，manual 表示手工添加' })
  @Column({ type: 'varchar', length: 16, default: 'manual' })
    source: PermissionSource;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
    createDate: Date;
    
  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
    updateDate: Date;
}