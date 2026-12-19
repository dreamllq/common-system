/// <reference types="vite/client" />
/// <reference types="vite-plugin-pages/client" />

declare module 'element-plus/dist/locale/zh-cn.mjs' {
  import { Language } from 'element-plus/es/locale';

  const zhCn: Language;
  export default zhCn;
}

declare module 'lc-error-definition';
