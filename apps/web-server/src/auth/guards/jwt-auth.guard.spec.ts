import { ExecutionContext, ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard';

const IS_PUBLIC_KEY = 'isPublic';

describe('JwtAuthGuard', () => {
  let reflector: { getAllAndOverride: Mock };
  let passport: ReturnType<typeof vi.spyOn>;
  let guard: JwtAuthGuard;

  const createContext = (options: { isPublic?: boolean; handler?: boolean; class?: boolean }) =>
    ({
      getHandler: () => options,
      getClass: () => options
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: vi.fn((key: symbol | string, targets: unknown[]) => {
        if (key === IS_PUBLIC_KEY) {
          return (targets[0] as { isPublic?: boolean })?.isPublic ?? (targets[1] as { isPublic?: boolean })?.isPublic;
        }
        return undefined;
      })
    };
    guard = new JwtAuthGuard(reflector as any);
    passport = vi.spyOn(Object.getPrototypeOf(JwtAuthGuard.prototype), 'canActivate').mockReturnValue('passport');
  });

  it('skips passport on routes marked public', () => {
    expect(guard.canActivate(createContext({ isPublic: true }))).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });

  it('asks the handler for the public marker', () => {
    reflector.getAllAndOverride.mockImplementation((_key: unknown, targets: unknown[]) => (targets[0] as { isPublic?: boolean })?.isPublic);
    expect(guard.canActivate(createContext({ isPublic: true }))).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [expect.anything(), expect.anything()]);
  });

  it('hands every other route to passport', () => {
    expect(guard.canActivate(createContext({}))).toBe('passport');
    expect(passport).toHaveBeenCalledWith(expect.anything());
  });

  it('returns the authenticated account untouched', () => {
    const user = { id: 'u1', sessionId: 's1', authMode: 'cookie' };

    expect(guard.handleRequest(null, user, undefined)).toBe(user);
  });

  it('rethrows the error passport reports', () => {
    const failure = new UnauthorizedException();

    expect(() => guard.handleRequest(failure, false, undefined)).toThrow(failure);
  });

  it('keeps the specific reason the session service gave instead of a bare 401', () => {
    const reason = new HttpException({ message: '账号已停用', code: 11012 }, 401);

    let thrown: unknown;
    try {
      guard.handleRequest(null, false, reason);
    } catch (e) {
      thrown = e;
    }

    expect(thrown).toBe(reason);
    expect((thrown as HttpException).getResponse()).toEqual({ message: '账号已停用', code: 11012 });
  });

  it('falls back to a plain unauthorized error when nothing more specific is known', () => {
    let thrown: unknown;
    try {
      guard.handleRequest(null, false, 'No auth token');
    } catch (e) {
      thrown = e;
    }

    expect(thrown).toBeInstanceOf(UnauthorizedException);
    expect(thrown).not.toBeInstanceOf(ForbiddenException);
  });
});
