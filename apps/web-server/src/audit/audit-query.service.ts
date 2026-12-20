import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, FindOptionsWhere, LessThanOrEqual, Like, MoreThanOrEqual, Repository } from 'typeorm';
import { IamAuditEvent } from 'src/iam/audit/iam-audit-event.entity';
import { AuditActions, AuditAction } from 'src/iam/audit/security-audit.service';
import { AuditLog } from './audit-log.entity';
import type { AuditRequestQueryDto, AuditSecurityQueryDto } from './audit-query.dto';

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  [AuditActions.loginSuccess]: '登录成功',
  [AuditActions.loginFailure]: '登录失败',
  [AuditActions.logout]: '退出登录',
  [AuditActions.tokenRefresh]: '刷新令牌',
  [AuditActions.refreshTokenReused]: '刷新令牌被重放',
  [AuditActions.sessionRevoked]: '会话被吊销',
  [AuditActions.accessDenied]: '访问被拒绝',
  [AuditActions.accountDisabled]: '账号停用',
  [AuditActions.passwordChanged]: '口令修改',
  [AuditActions.passwordReset]: '口令被重置',
  [AuditActions.reauthSuccess]: '验证身份成功',
  [AuditActions.reauthFailure]: '验证身份失败',
  [AuditActions.identityLogin]: '第三方登录',
  [AuditActions.identityRegistered]: '第三方账号自动注册',
  [AuditActions.identityBound]: '绑定第三方账号',
  [AuditActions.identityUnbound]: '解绑第三方账号'
};

export interface AuditQuery {
  pageNo: number;
  pageSize: number;
  userId?: string;
  from?: string;
  to?: string;
}

const DEFAULT_PAGE_SIZE = 20;

@Injectable()
export class AuditQueryService {
  constructor(
    @InjectRepository(IamAuditEvent) private readonly eventRepository: Repository<IamAuditEvent>,
    @InjectRepository(AuditLog) private readonly requestRepository: Repository<AuditLog>
  ) {}

  actionCatalog() {
    return Object.entries(AUDIT_ACTION_LABELS).map(([action, label]) => ({ action, label }));
  }

  securityEvents(query: AuditSecurityQueryDto) {
    const where: FindOptionsWhere<IamAuditEvent> = this.commonWhere(query);
    if (query.action) {
      where.action = query.action;
    }
    if (query.result) {
      where.result = query.result as IamAuditEvent['result'];
    }
    return this.eventRepository.findAndCount({ where, order: { createDate: 'DESC' }, ...this.page(query) });
  }

  requests(query: AuditRequestQueryDto) {
    const where: FindOptionsWhere<AuditLog> = this.commonWhere(query);
    if (query.method) {
      where.method = query.method.toUpperCase();
    }
    if (query.path) {
      where.path = Like(`%${query.path}%`);
    }
    return this.requestRepository.findAndCount({ where, order: { createDate: 'DESC' }, ...this.page(query) });
  }

  private commonWhere(query: AuditQuery): Record<string, unknown> {
    const where: Record<string, unknown> = {};
    if (query.userId) {
      where.userId = query.userId;
    }
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    if (from && to) {
      where.createDate = And(MoreThanOrEqual(from), LessThanOrEqual(to));
    } else if (from) {
      where.createDate = MoreThanOrEqual(from);
    } else if (to) {
      where.createDate = LessThanOrEqual(to);
    }
    return where;
  }

  private page(query: AuditQuery) {
    const pageNo = query.pageNo ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    return { skip: (pageNo - 1) * pageSize, take: pageSize };
  }
}
