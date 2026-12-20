import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AuditResult = 'success' | 'failure' | 'denied';

@Entity('iam_audit_event')
@Index(['userId', 'createDate'])
@Index(['action', 'createDate'])
export class IamAuditEvent {
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @Column({ type: 'char', length: 36, nullable: true })
    userId: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
    sessionId: string | null;

  @Column({ type: 'varchar', length: 64 })
    action: string;

  @Column({ type: 'varchar', length: 16 })
    result: AuditResult;

  @Column({ type: 'varchar', length: 255, nullable: true })
    reason: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
    target: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
    ip: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
    userAgent: string | null;

  @Column({ type: 'json', nullable: true })
    details: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'datetime' })
    createDate: Date;
}
