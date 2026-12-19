import type { App } from 'vue';
import errorHandler from './handler';

export default {
  install(app: App) {
    app.config.errorHandler = function (err: unknown) {
      errorHandler(err);
    };
    
    window.onerror = (message, source, line, column, err) => {
      errorHandler(err);
    };
    
    window.addEventListener('unhandledrejection', event => {
      event.preventDefault();
      errorHandler(event.reason);
    });
  }
};
