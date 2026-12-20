import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AuthMode = 'cookie' | 'bearer';

@Entity('iam_session')
@Index(['userId', 'revokedAt'])
export class IamSession {
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @Column({ type: 'char', length: 36 })
    userId: string;

  @Column({ type: 'varchar', length: 64 })
    refreshTokenHash: string;

  @Column({ type: 'varchar', length: 16 })
    mode: AuthMode;

  @Column({ type: 'varchar', length: 100 })
    authMethods: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
    ip: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
    userAgent: string | null;

  @Column({ default: false })
    mustChangePassword: boolean;

  @Column({ type: 'datetime', nullable: true })
    authenticatedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
    systemCode: string | null;

  @CreateDateColumn({ type: 'datetime' })
    createDate: Date;

  @Column({ type: 'datetime' })
    lastRefreshedAt: Date;

  @Column({ type: 'datetime' })
    idleExpiresAt: Date;

  @Column({ type: 'datetime' })
    absoluteExpiresAt: Date;

  @Column({ type: 'datetime', nullable: true })
    revokedAt: Date | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
    revokeReason: string | null;
}
