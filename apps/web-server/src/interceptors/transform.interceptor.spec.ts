import { describe, expect, it } from 'vitest';
import { of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

const createContext = (url: string, body: unknown) => ({
  switchToHttp: () => ({ getRequest: () => ({ url, method: 'GET', body }) })
});

const collect = (interceptor: TransformInterceptor, context: unknown, data: unknown) =>
  new Promise<unknown>((resolve, reject) => {
    interceptor.intercept(context as never, { handle: () => of(data) }).subscribe({
      next: resolve,
      error: reject,
      complete: () => undefined
    });
  });

describe('TransformInterceptor', () => {
  it('wraps the handler result in the success envelope', async () => {
    const interceptor = new TransformInterceptor();

    await expect(collect(interceptor, createContext('/api/users', {}), [{ id: 'u1' }])).resolves.toEqual({
      data: [{ id: 'u1' }],
      code: 200,
      message: '请求成功'
    });
  });

  it('keeps falsy results such as false and undefined in the data field', async () => {
    const interceptor = new TransformInterceptor();

    await expect(collect(interceptor, createContext('/api/auth/verify', undefined), false)).resolves.toEqual({
      data: false,
      code: 200,
      message: '请求成功'
    });
  });
});
