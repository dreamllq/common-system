const { Logger } = require('@nestjs/common');

['log', 'error', 'warn', 'debug', 'verbose', 'fatal'].forEach(level => {
  if (typeof Logger.prototype[level] === 'function') {
    jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
  }
});
