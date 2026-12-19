import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import vueJsx from '@vitejs/plugin-vue-jsx';
import Pages from 'vite-plugin-pages';
export default ({ mode }: { mode: string }) => {

  const env = loadEnv(mode, process.cwd());

  const apiTarget = env.VITE_PROXY_API_TARGET || 'http://127.0.0.1:3000';
  const wsTarget = env.VITE_PROXY_WS_TARGET || apiTarget;

  return defineConfig({
    plugins: [
      vue(),
      vueJsx(),
      Pages({
        dirs: 'src/views/pages',
        routeStyle: 'nuxt'
      })
    ],
    base: '/web',
    resolve: {
      alias: { '@': resolve(import.meta.dirname, 'src') },
      extensions: [
        '.mjs',
        '.js',
        '.ts',
        '.jsx',
        '.tsx',
        '.json',
        '.vue'
      ]
    },
    server: {
      proxy: {
        '/api': { target: apiTarget },
        '/socket.io': {
          target: wsTarget,
          ws: true
        }
      }
    }
  });
};
