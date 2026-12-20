import { ArgumentsHost, HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import { vi } from 'vitest';
import { QueryFailedError } from 'typeorm';
import { AllExceptionsFilter } from './all-exceptions.filter';

const createHost = (url: string) => {
  const json = vi.fn();
  const setHeader = vi.fn();
  const status = vi.fn(() => ({ json }));
  const res = { status, setHeader };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ url }) })
  };
  return { host: host as any, status, json, setHeader };
};


describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let errorLogger: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    errorLogger = vi.spyOn((filter as any).logger, 'error').mockImplementation(() => undefined);
  });

  it('responds with status, message and validation details of a bad request', () => {
    const { host, status, json } = createHost('/api/users');

    filter.catch(new HttpException({ message: 'Validation failed', details: [{ property: 'name' }] }, HttpStatus.BAD_REQUEST), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      code: 400,
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      path: '/api/users',
      error: 'Bad Request',
      details: [{ property: 'name' }],
      message: 'Validation failed'
    });
  });

  it('propagates the business code of the exception body', () => {
    const { host, status, json } = createHost('/api/auth/loginBySmsCode');

    filter.catch(new HttpException({ message: '登录失败', code: 11002 }, HttpStatus.BAD_REQUEST), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 11002, message: '登录失败' }));
  });

  it('forwards a retry hint as a header and a field', () => {
    const created = createHost('/api/auth/login');
    filter.catch(new HttpException({ message: '稍后再试', code: 11014, retryAfterSeconds: 2.2 }, 429), created.host);

    expect(created.status).toHaveBeenCalledWith(429);
    expect(created.setHeader).toHaveBeenCalledWith('Retry-After', '3');
    expect(created.json.mock.calls[0][0]).toMatchObject({ code: 11014, message: '稍后再试', retryAfterSeconds: 3 });
  });

  it('leaves the retry hint out when the exception carries none', () => {
    const created = createHost('/api/x');
    filter.catch(new HttpException({ message: 'x' }, 400), created.host);

    expect(created.setHeader).not.toHaveBeenCalled();
    expect(created.json.mock.calls[0][0]).not.toHaveProperty('retryAfterSeconds');
  });

  it('labels the error with the reason phrase of its status', () => {
    const { host, status, json } = createHost('/api/users/u1');

    filter.catch(new UnauthorizedException('login required'), host);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 401, error: 'Unauthorized', message: 'login required' }));
  });

  it('reports duplicate records as a conflict', () => {
    const { host, status, json } = createHost('/api/users');

    const duplicate = new QueryFailedError('insert', [], new Error('Duplicate entry') as any);
    (duplicate as any).code = 'ER_DUP_ENTRY';

    filter.catch(duplicate, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 409, message: '数据已存在' }));
  });

  it('hides internals of unexpected errors behind a generic 500', () => {
    const { host, status, json } = createHost('/api/users');

    filter.catch(new TypeError('secret stack details'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 500, message: 'Internal Server Error' }));
    expect(errorLogger).toHaveBeenCalled();
  });
});
