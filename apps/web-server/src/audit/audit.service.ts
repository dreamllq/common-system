import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';

export type AuditEntry = {
  userId?: string | null;
  method: string;
  path: string;
  ip?: string | null;
  userAgent?: string | null;
};

@Injectable()
export class AuditService {
  private logger = new Logger('AuditService');

  constructor(
    @InjectRepository(AuditLog)
    private auditLogRepository: Repository<AuditLog>
  ) {}

  async record(entry: AuditEntry) {
    try {
      await this.auditLogRepository.insert({
        userId: entry.userId ?? null,
        method: entry.method,
        path: entry.path.slice(0, 500),
        ip: entry.ip ?? null,
        userAgent: entry.userAgent?.slice(0, 255) ?? null
      });
    } catch (e) {
      this.logger.warn(`audit log failed: ${(e as Error).message}`);
    }
  }
}
