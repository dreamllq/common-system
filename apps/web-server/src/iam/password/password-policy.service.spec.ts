import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { loadAuthPolicy, type AuthPolicy } from '../auth-policy';
import { PASSWORD_ERROR_CODES, PasswordPolicyService, type PasswordContext } from './password-policy.service';

vi.mock('src/common/password-hash', () => ({ verifyPassword: vi.fn() }));

import { verifyPassword } from 'src/common/password-hash';

describe('PasswordPolicyService', () => {
  let policy: AuthPolicy;
  let repository: { find: Mock; insert: Mock; delete: Mock };
  let service: PasswordPolicyService;

  const rejection = (target: PasswordPolicyService, plain: string, context: PasswordContext = {}) => {
    try {
      target.validate(plain, context);
    } catch (e) {
      return e as HttpException;
    }
    return null;
  };

  beforeEach(() => {
    policy = loadAuthPolicy({ NODE_ENV: 'test' });
    repository = { find: vi.fn().mockResolvedValue([]), insert: vi.fn().mockResolvedValue({}), delete: vi.fn() };
    service = new PasswordPolicyService(policy, repository as any);
    vi.mocked(verifyPassword).mockReset();
  });

  describe('validate', () => {
    it.each([
      ['mixed', 'Str0ng!pass'],
      ['three classes without a digit', 'abcd-EFGH!'],
      ['symbols count as a class', 'ABCdef!!']
    ])('accepts a %s password', (_label, plain) => {
      expect(rejection(service, plain, { username: 'bob', mobile: '13800000000' })).toBeNull();
    });

    it.each([
      ['too short', 'Sh0r!d', {}, '至少 8 位'],
      ['made of too few character classes', 'alllowercase', {}, '至少包含 3 类字符'],
      ['letters and digits in a single case', 'abcdef12', {}, '至少包含 3 类字符'],
      ['containing the username', 'X9!robert', { username: 'robert' }, '不能包含用户名'],
      ['containing the mobile number', 'ab13800000000!C', { mobile: '13800000000' }, '不能包含手机号']
    ])('rejects a password that is %s', (_label, plain, context, problem) => {
      const error = rejection(service, plain, context);

      expect(error).toBeInstanceOf(HttpException);
      expect(error!.getStatus()).toBe(400);
      expect(error!.getResponse()).toMatchObject({ code: PASSWORD_ERROR_CODES.tooWeak });
      expect((error!.getResponse() as { message: string }).message).toContain(problem);
    });

    it('lists every problem at once', () => {
      const error = rejection(service, 'bobby', { username: 'bobby' });

      expect((error!.getResponse() as { message: string }).message).toBe(
        '口令不符合要求：至少 8 位；至少包含 3 类字符（大写字母、小写字母、数字、符号）；不能包含用户名'
      );
    });

    it('ignores identifiers too short to be meaningful', () => {
      expect(rejection(service, 'ab!Cdefgh', { username: 'ab', mobile: '138' })).toBeNull();
    });

    it('follows the configured length, classes and tolerance', () => {
      const strict = new PasswordPolicyService(loadAuthPolicy({ LWS_AUTH_PASSWORD_MIN_LENGTH: '12', LWS_AUTH_PASSWORD_MIN_CLASSES: '4' }), repository as any);
      const lenient = new PasswordPolicyService(loadAuthPolicy({ LWS_AUTH_PASSWORD_MIN_LENGTH: '4', LWS_AUTH_PASSWORD_MIN_CLASSES: '1' }), repository as any);

      expect(rejection(strict, 'abcdef')).toMatchObject({ message: '口令不符合要求：至少 12 位；至少包含 4 类字符（大写字母、小写字母、数字、符号）' });
      expect(rejection(strict, 'Str0ng!passWord')).toBeNull();
      expect(rejection(lenient, '1234')).toBeNull();
    });
  });

  describe('assertNotReused', () => {
    it('rejects a password that matches one of the recent hashes', async () => {
      repository.find.mockResolvedValue([{ hash: 'newest' }, { hash: 'older' }]);
      vi.mocked(verifyPassword).mockImplementation(async hash => hash === 'older');

      const error = await service.assertNotReused('u1', 'again').catch(e => e);

      expect((error as HttpException).getResponse()).toEqual({ message: '最近 5 次使用过的口令不能再用', code: PASSWORD_ERROR_CODES.reused });
      expect(repository.find).toHaveBeenCalledWith({ where: { userId: 'u1' }, order: { id: 'DESC' }, take: 5 });
    });

    it('passes when none of the recent hashes matches', async () => {
      repository.find.mockResolvedValue([{ hash: 'old' }]);
      vi.mocked(verifyPassword).mockResolvedValue(false);

      await expect(service.assertNotReused('u1', 'fresh')).resolves.toBeUndefined();
    });

    it('skips the check when the history is disabled', async () => {
      const open = new PasswordPolicyService(loadAuthPolicy({ LWS_AUTH_PASSWORD_HISTORY: '0' }), repository as any);

      await open.assertNotReused('u1', 'anything');

      expect(repository.find).not.toHaveBeenCalled();
    });
  });

  describe('record', () => {
    type Row = { id: number; userId: string; hash: string };

    function createTable() {
      const rows: Row[] = [];
      let nextId = 1;
      const repository = {
        rows,
        find: vi.fn(async (options: { where: { userId: string }; take?: number }) => {
          const mine = rows.filter(row => row.userId === options.where.userId).sort((a, b) => b.id - a.id);
          return mine.slice(0, options.take ?? mine.length);
        }),
        insert: vi.fn(async (row: { userId: string; hash: string }) => {
          rows.push({ id: nextId++, ...row });
          return {};
        }),
        delete: vi.fn(async (criteria: { userId: string }) => {
          const before = rows.length;
          rows.splice(0, rows.length, ...rows.filter(row => row.userId !== criteria.userId));
          return { affected: before - rows.length };
        }),
        createQueryBuilder: vi.fn(() => {
          let userId = '';
          let kept: number[] = [];
          const chain = {
            delete: () => chain,
            from: () => chain,
            where: (_clause: string, params: { userId: string }) => {
              userId = params.userId;
              return chain;
            },
            andWhere: (_clause: string, params: { kept: number[] }) => {
              kept = params.kept;
              return chain;
            },
            execute: vi.fn(async () => {
              rows.splice(0, rows.length, ...rows.filter(row => row.userId !== userId || kept.includes(row.id)));
              return { affected: 0 };
            })
          };
          return chain;
        })
      };
      return { repository, rows };
    }

    it('keeps only the newest hashes of an account and leaves other accounts alone', async () => {
      const { repository, rows } = createTable();
      const service = new PasswordPolicyService(policy, repository as any);

      for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7']) {
        await service.record('u1', hash);
      }
      await service.record('u2', 'other');

      expect(rows.filter(row => row.userId === 'u1').map(row => row.hash)).toEqual(['h3', 'h4', 'h5', 'h6', 'h7']);
      expect(rows.filter(row => row.userId === 'u2')).toHaveLength(1);
    });

    it('ignores an account without a password', async () => {
      const { repository: table } = createTable();
      const recording = new PasswordPolicyService(policy, table as any);

      await recording.record('u1', null);

      expect(table.insert).not.toHaveBeenCalled();
      expect(table.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('keeps no history at all when it is disabled', async () => {
      const { repository: table } = createTable();
      const open = new PasswordPolicyService(loadAuthPolicy({ LWS_AUTH_PASSWORD_HISTORY: '0' }), table as any);

      await open.record('u1', 'hash');

      expect(table.insert).not.toHaveBeenCalled();
      expect(table.delete).toHaveBeenCalledWith({ userId: 'u1' });
    });
  });
});
