import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { DataScopeService, type ScopeConstraint } from 'src/iam/authz/data-scope.service';
import { MallOrderService } from './mall-order.service';

describe('MallOrderService', () => {
  let orders: { findAndCount: Mock };
  let constraint: ScopeConstraint;
  let service: MallOrderService;
  let requested: unknown;

  beforeEach(() => {
    orders = { findAndCount: vi.fn().mockResolvedValue([[], 0]) };
    service = new MallOrderService(
      orders as any,
      {} as any,
      {} as any,
      {} as any,
      {
        of: vi.fn(async (request: unknown) => {
          requested = request;
          return constraint;
        }),
        where: vi.fn((scope: ScopeConstraint, filters: Record<string, unknown>) =>
          scope.all ? filters : [{ ...filters, creator: { id: scope.userId } }, { ...filters, creator: { deptId: ['d1'] } }]
        )
      } as unknown as DataScopeService
    );
  });

  it('leaves the management list unfiltered for an unrestricted range', async () => {
    constraint = { all: true, userId: null, deptIds: null };

    await service.paginate({ pageNo: 1, pageSize: 20 }, { user: { id: 'u1' } } as any);

    expect(requested).toEqual({ user: { id: 'u1' } });
    expect(orders.findAndCount.mock.calls[0][0]).toMatchObject({ where: {}, take: 20, relations: { creator: true, goods: { good: true } } });
  });

  it('narrows the management list to the owner and the departments of the range', async () => {
    constraint = { all: false, userId: 'u1', deptIds: ['d1'] };

    await service.paginate({ pageNo: 2, pageSize: 10 }, { user: { id: 'u1' } } as any);

    const query = orders.findAndCount.mock.calls[0][0];
    expect(query.skip).toBe(10);
    expect(query.where).toEqual([{ creator: { id: 'u1' } }, { creator: { deptId: ['d1'] } }]);
  });
});
