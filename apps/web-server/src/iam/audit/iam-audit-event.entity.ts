import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AuditResult = 'success' | 'failure' | 'denied';

@Entity('iam_audit_event')
@Index(['userId', 'createDate'])
@Index(['action', 'createDate'])
export class IamAuditEvent {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @ApiPropertyOptional({ description: '账号 id，匿名请求为空' })
  @Column({ type: 'char', length: 36, nullable: true })
    userId: string | null;

  @ApiPropertyOptional({ description: '会话 id' })
  @Column({ type: 'varchar', length: 36, nullable: true })
    sessionId: string | null;

  @ApiProperty({ description: '事件类型，如 login.success' })
  @Column({ type: 'varchar', length: 64 })
    action: string;

  @ApiProperty({ enum: ['success', 'failure', 'denied'] })
  @Column({ type: 'varchar', length: 16 })
    result: AuditResult;

  @ApiPropertyOptional({ description: '原因' })
  @Column({ type: 'varchar', length: 255, nullable: true })
    reason: string | null;

  @ApiPropertyOptional({ description: '对象，如权限键或请求' })
  @Column({ type: 'varchar', length: 100, nullable: true })
    target: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 64, nullable: true })
    ip: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
    userAgent: string | null;

  @ApiPropertyOptional({ type: Object })
  @Column({ type: 'json', nullable: true })
    details: Record<string, unknown> | null;

  @ApiProperty()
  @CreateDateColumn({ type: 'datetime' })
    createDate: Date;
}
