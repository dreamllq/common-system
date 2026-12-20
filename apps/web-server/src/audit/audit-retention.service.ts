import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LessThan, Repository } from 'typeorm';
import { IamAuditEvent } from 'src/iam/audit/iam-audit-event.entity';
import { IamSession } from 'src/iam/session/iam-session.entity';
import { AuditLog } from './audit-log.entity';

export const AUDIT_RETENTION_DAYS = Number(process.env.LWS_AUDIT_RETENTION_DAYS ?? 90);
const SESSION_GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PurgeResult {
  events: number;
  requests: number;
  sessions: number;
}

@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(
    @InjectRepository(IamAuditEvent) private readonly eventRepository: Repository<IamAuditEvent>,
    @InjectRepository(AuditLog) private readonly requestRepository: Repository<AuditLog>,
    @InjectRepository(IamSession) private readonly sessionRepository: Repository<IamSession>
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpired(now: Date = new Date()): Promise<PurgeResult> {
    const result: PurgeResult = { events: 0, requests: 0, sessions: 0 };
    if (Number.isFinite(AUDIT_RETENTION_DAYS) && AUDIT_RETENTION_DAYS > 0) {
      const cutoff = new Date(now.getTime() - AUDIT_RETENTION_DAYS * DAY_MS);
      result.events = (await this.eventRepository.delete({ createDate: LessThan(cutoff) })).affected ?? 0;
      result.requests = (await this.requestRepository.delete({ createDate: LessThan(cutoff) })).affected ?? 0;
    }
    result.sessions = (await this.sessionRepository.delete({ absoluteExpiresAt: LessThan(new Date(now.getTime() - SESSION_GRACE_DAYS * DAY_MS)) })).affected ?? 0;
    this.logger.log(`audit retention: removed ${result.events} events, ${result.requests} requests, ${result.sessions} sessions`);
    return result;
  }
}
