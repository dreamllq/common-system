import { describe, expect, it } from 'vitest';
import AuthorizationError from './errors/authorization-error';
import HttpError from './errors/http-error';
import InterfaceError from './errors/interface-error';

describe('error definitions', () => {
  it('exposes the message and a 401 status on authorization errors', () => {
    const error = new AuthorizationError('登录过期');

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('登录过期');
    expect(error.status).toBe(401);
  });

  it('carries the http status given by the caller', () => {
    expect(new HttpError('登录失败', 400)).toMatchObject({ message: '登录失败', status: 400 });
    expect(new HttpError('接口调用异常', 500)).toMatchObject({ message: '接口调用异常', status: 500 });
  });

  it('reports a successful http status together with the business code', () => {
    expect(new InterfaceError('请求失败', 11002)).toMatchObject({ message: '请求失败', code: 11002, status: 200 });
  });
});
