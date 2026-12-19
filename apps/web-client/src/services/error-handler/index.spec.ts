import { createApp } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import errorHandler from './handler';
import plugin from './index';

vi.mock('./handler', () => ({ default: vi.fn() }));

const app = createApp({});

describe('error handler plugin', () => {
  beforeEach(() => {
    plugin.install(app);
  });

  it('delegates vue application errors to the handler', () => {
    const error = new Error('render failed');

    app.config.errorHandler!(error, null, 'render function');

    expect(errorHandler).toHaveBeenCalledWith(error);
  });

  it('delegates uncaught window errors to the handler', () => {
    const error = new Error('script failed');

    window.onerror!('Uncaught Error: script failed', 'app.js', 1, 2, error);

    expect(errorHandler).toHaveBeenCalledWith(error);
  });

  it('delegates unhandled promise rejections and suppresses the default console output', () => {
    const reason = new Error('rejected');

    const event = new Event('unhandledrejection', { cancelable: true });
    Object.defineProperty(event, 'reason', { value: reason });
    window.dispatchEvent(event);

    expect(errorHandler).toHaveBeenCalledWith(reason);
    expect(event.defaultPrevented).toBe(true);
  });
});
