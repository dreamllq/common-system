import { UnauthorizedException } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { JwtStrategy } from './jwt.strategy';
import { LocalStrategy } from './local.strategy';

describe('LocalStrategy', () => {
  let authService: { validateUser: Mock };
  let strategy: LocalStrategy;

  beforeEach(() => {
    authService = { validateUser: vi.fn() };
    strategy = new LocalStrategy(authService as any);
  });

  it('returns the user when the credentials are valid', async () => {
    authService.validateUser.mockResolvedValue({ id: 'u1' });

    await expect(strategy.validate('admin', 'secret')).resolves.toEqual({ id: 'u1' });
    expect(authService.validateUser).toHaveBeenCalledWith('admin', 'secret');
  });

  it('throws UnauthorizedException when the credentials are invalid', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(strategy.validate('admin', 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    strategy = new JwtStrategy();
  });

  it('maps the token subject to the request user id', async () => {
    await expect(strategy.validate({ sub: 'u1', iat: 1, exp: 2 })).resolves.toEqual({ id: 'u1' });
  });
});
