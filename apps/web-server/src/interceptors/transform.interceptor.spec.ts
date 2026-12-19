import { of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

describe('TransformInterceptor', () => {
  it('wraps the handler result in the success envelope', (done) => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ url: '/api/users', body: {} }) })
    };

    interceptor.intercept(context as any, { handle: () => of([{ id: 'u1' }]) }).subscribe({
      next: value => {
        expect(value).toEqual({ data: [{ id: 'u1' }], code: 200, message: '请求成功' });
      },
      error: done,
      complete: done
    });
  });

  it('keeps falsy results such as false and undefined in the data field', (done) => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ url: '/api/auth/verify', body: undefined }) })
    };

    interceptor.intercept(context as any, { handle: () => of(false) }).subscribe({
      next: value => {
        expect(value).toEqual({ data: false, code: 200, message: '请求成功' });
      },
      error: done,
      complete: done
    });
  });
});
