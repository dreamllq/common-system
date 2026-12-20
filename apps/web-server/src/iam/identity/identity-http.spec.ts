import { describe, expect, it } from 'vitest';
import {
  IdentityExchangeError,
  assertOk,
  buildUrl,
  parseBody,
} from './identity-http';

describe('identity http helpers', () => {
  it('appends only the parameters that have a value', () => {
    expect(
      buildUrl('https://example.test/a?x=1', {
        b: 'two words',
        skip: undefined,
      }),
    ).toBe('https://example.test/a?x=1&b=two+words');
    expect(buildUrl('https://example.test/a', {})).toBe(
      'https://example.test/a?',
    );
  });

  it('adds nothing when there is no query at all', () => {
    expect(buildUrl('https://example.test/a', undefined)).toBe('https://example.test/a?');
  });

  it('reads json, url encoded pairs and jsonp answers alike', () => {
    expect(parseBody('{"access_token":"t","ret":0}')).toEqual({
      access_token: 't',
      ret: 0,
    });
    expect(parseBody('access_token=t&expires_in=7776000&')).toEqual({
      access_token: 't',
      expires_in: '7776000',
    });
    expect(parseBody('callback( {"client_id":"1","openid":"o"} );')).toEqual({
      client_id: '1',
      openid: 'o',
    });
    expect(parseBody('')).toEqual({});
  });

  it('turns an http failure and a refused answer into an exchange error and hands the body out otherwise', () => {
    const http = { status: 400, contentType: 'text/plain', data: 'nope' };
    expect(() => assertOk('qq', '换取 access_token', http, () => null)).toThrow(
      IdentityExchangeError,
    );

    const refused = assertOk(
      'qq',
      '读取用户信息',
      { status: 200, contentType: '', data: '{"ret":0,"msg":"ok"}' },
      () => null,
    );
    expect(refused).toEqual({ ret: 0, msg: 'ok' });

    let caught: unknown;
    try {
      assertOk(
        'qq',
        '读取用户信息',
        { status: 200, contentType: '', data: '{"ret":100030,"msg":"no"}' },
        (body) => (Number(body.ret) !== 0 ? String(body.msg) : null),
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(IdentityExchangeError);
    expect((caught as IdentityExchangeError).code).toBe('exchangeFailed');
    expect((caught as IdentityExchangeError).message).toContain('读取用户信息');
  });
});
