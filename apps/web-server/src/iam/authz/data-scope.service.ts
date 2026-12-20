import { ForbiddenException, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { DepartmentService } from 'src/department/department.service';
import type { AuthenticatedRequest } from '../guards/request-guards';
import type { EffectiveScope } from './abac/scope';

export const DATA_SCOPE_DENIED_CODE = 11024;

export interface ScopeConstraint {
  all: boolean;
  userId: string | null;
  deptIds: string[] | null;
}

export const EVERYTHING: ScopeConstraint = {
  all: true,
  userId: null,
  deptIds: null,
};

export interface ScopedRecord {
  id?: string;
  deptId?: string | null;
  creator?: { id?: string; deptId?: string | null } | null;
}

@Injectable()
export class DataScopeService {
  constructor(private readonly departments: DepartmentService) {}

  async of(
    request: AuthenticatedRequest | undefined,
  ): Promise<ScopeConstraint> {
    const authz = request?.authz;
    if (!authz || authz.scope.all) {
      return EVERYTHING;
    }
    return this.constraint(
      authz.scope,
      request!.user!.id,
      authz.deptId ?? null,
    );
  }

  where(
    constraint: ScopeConstraint,
    filters: Record<string, unknown>,
    relation = 'creator',
  ): Record<string, unknown> | Record<string, unknown>[] {
    const fragments = this.ownerFragments(constraint, relation);
    return fragments.length === 0
      ? filters
      : fragments.map((fragment) => ({ ...filters, ...fragment }));
  }

  ownerFragments(
    constraint: ScopeConstraint,
    relation = 'creator',
  ): Record<string, unknown>[] {
    if (constraint.all || !constraint.userId) {
      return [];
    }
    const fragments: Record<string, unknown>[] = [
      { [relation]: { id: constraint.userId } },
    ];
    if (constraint.deptIds) {
      fragments.push({ [relation]: { deptId: In(constraint.deptIds) } });
    }
    return fragments;
  }

  selfFragments(constraint: ScopeConstraint): Record<string, unknown>[] {
    if (constraint.all || !constraint.userId) {
      return [];
    }
    const fragments: Record<string, unknown>[] = [{ id: constraint.userId }];
    if (constraint.deptIds) {
      fragments.push({ deptId: In(constraint.deptIds) });
    }
    return fragments;
  }

  owns(
    constraint: ScopeConstraint,
    record: ScopedRecord | null | undefined,
  ): boolean {
    if (constraint.all || !record) {
      return true;
    }
    const owner: ScopedRecord = record.creator ?? record;
    if (owner.id === constraint.userId) {
      return true;
    }
    return (
      typeof owner.deptId === 'string' &&
      (constraint.deptIds ?? []).includes(owner.deptId)
    );
  }

  assertWithin(
    constraint: ScopeConstraint,
    record: ScopedRecord | null | undefined,
  ): void {
    if (!this.owns(constraint, record)) {
      throw new ForbiddenException({
        message: '目标不在你的数据范围内',
        code: DATA_SCOPE_DENIED_CODE,
      });
    }
  }

  private async constraint(
    scope: EffectiveScope,
    userId: string,
    deptId: string | null,
  ): Promise<ScopeConstraint> {
    const deptIds = new Set(scope.deptIds);
    if (scope.ownDept && deptId) {
      deptIds.add(deptId);
      if (scope.ownDeptAndBelow) {
        for (const department of await this.departments.descendantsOf(deptId)) {
          deptIds.add(department.id);
        }
      }
    }
    return {
      all: false,
      userId,
      deptIds: deptIds.size > 0 ? [...deptIds] : null,
    };
  }
}
