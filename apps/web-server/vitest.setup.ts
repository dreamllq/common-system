import { vi } from 'vitest';
import { Logger } from '@nestjs/common';

type LoggerPrototype = Record<string, (() => void) | undefined>;
const loggerPrototype = Logger.prototype as unknown as LoggerPrototype;

for (const level of ['log', 'error', 'warn', 'debug', 'verbose', 'fatal']) {
  if (typeof loggerPrototype[level] === 'function') {
    const prototype = Logger.prototype as unknown as Record<string, () => void>;
    vi.spyOn(prototype, level).mockImplementation(() => undefined);
  }
}
