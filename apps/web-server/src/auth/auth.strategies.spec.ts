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

    const request = { ip: '203.0.113.9' };

    await expect(strategy.validate(request as any, 'admin', 'secret')).resolves.toEqual({ id: 'u1' });
    expect(authService.validateUser).toHaveBeenCalledWith('admin', 'secret', request);
  });

  it('throws UnauthorizedException when the credentials are invalid', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(strategy.validate({} as any, 'admin', 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('JwtStrategy', () => {
  let authService: { verifyPayload: Mock };
  let strategy: JwtStrategy;

  beforeEach(() => {
    authService = { verifyPayload: vi.fn().mockResolvedValue({ id: 'u1', sessionId: 's1', authMode: 'bearer' }) };
    strategy = new JwtStrategy(authService as any);
  });

  it('lets the session service check the signed payload and returns the request user', async () => {
    const payload = { sub: 'u1', sid: 's1', am: 'bearer', iat: 1, exp: 2 };

    await expect(strategy.validate(payload)).resolves.toEqual({
      id: 'u1',
      sessionId: 's1',
      authMode: 'bearer'
    });
    expect(authService.verifyPayload).toHaveBeenCalledWith(payload);
  });

  it('accepts the access token from the authorization header or the auth cookie', () => {
    const extractor = (strategy as any)._jwtFromRequest;

    expect(extractor({ headers: { authorization: 'Bearer from-header' } })).toBe('from-header');
    expect(extractor({ headers: { cookie: 'other=1; lws_access_token=from-cookie; x=2' } })).toBe('from-cookie');
    expect(extractor({ headers: { authorization: 'Bearer from-header', cookie: 'lws_access_token=from-cookie' } })).toBe('from-header');
    expect(extractor({ headers: {} })).toBeUndefined();
  });
});
