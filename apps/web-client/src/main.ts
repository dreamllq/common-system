import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import errorHandler from './services/error-handler';
import ElementPlus from 'element-plus';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import zhCn from 'element-plus/dist/locale/zh-cn.mjs';
import 'normalize.css';
import 'element-plus/dist/index.css';
import './design/index.scss';
import './styles/index.scss';
import ContextMenu from '@imengyu/vue3-context-menu';
import { ClientSideRowModelModule, ModuleRegistry, provideGlobalGridOptions, themeBalham } from 'ag-grid-community';

ModuleRegistry.registerModules([ClientSideRowModelModule]);
provideGlobalGridOptions({ theme: themeBalham });

import { client } from './services/api/client.gen';
import { installHttpAuth } from './services/http-auth';

client.setConfig({ throwOnError: true });
installHttpAuth(client.instance);

const app = createApp(App);
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}
app.use(router);

app.use(ElementPlus, { locale: zhCn });
app.use(errorHandler);
app.use(ContextMenu);

app.mount('#app');