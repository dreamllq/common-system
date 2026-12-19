import { ApiProperty } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class AuditLog {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: '操作人id' })
  @Column({ type: 'char', length: 36, nullable: true })
  userId: string | null;

  @ApiProperty({ description: 'HTTP方法' })
  @Column({ type: 'varchar', length: 10 })
  method: string;

  @ApiProperty({ description: '请求路径' })
  @Column({ type: 'varchar', length: 500 })
  path: string;

  @ApiProperty({ description: '来源IP' })
  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @ApiProperty({ description: 'User-Agent' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createDate: Date;
}
