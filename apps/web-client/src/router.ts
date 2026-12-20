import { createRouter, createWebHistory } from 'vue-router';
import NotFoundPage from '@/views/layout/not-found';
import PermissionLayout from '@/views/layout/permission.vue';
import ForbiddenPage from '@/views/layout/forbidden.vue';
import autoRoutes from '~pages';
import { ensureAuthenticated } from '@/services/auth-session';
import { checkPermission, init as permissionInit } from '@/services/permission';
import { init as userInit } from '@/services/user';


const routes = [
  {
    path: '/initialization',
    name: 'initialization',
    component: () => import('@/views/initialization')
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/login')
  },
  {
    path: '/login-code',
    name: 'loginCode',
    component: () => import('@/views/login/code.vue')
  },
  {
    path: '/403',
    name: 'forbidden',
    component: ForbiddenPage,
    meta: {
      title: '403',
      routerTabIgnore: true
    }
  },
  {
    path: '/full',
    children: [
      {
        path: 'bi-view-export',
        name: 'bi-view-export',
        component: () => import('@/views/full-pages/bi-chart-export/index.vue')
      }
    ]
  },
  {
    path: '/',
    redirect: '/welcome'
  },
  {
    path: '/',
    component: () => import('@/views/layout'),
    children: [
      {
        path: '/',
        component: PermissionLayout,
        children: autoRoutes
      }
    ]
  },
  {
    path: '/:pathMatch(.*)',
    component: NotFoundPage,
    hidden: true,
    meta: {
      title: '404',
      routerTabIgnore: true
    }
  }
];


const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: routes
});

router.beforeEach(async (to) => {
  const isPublicRoute = to.path.startsWith('/login') || to.path === '/initialization';
  if (!isPublicRoute && !(await ensureAuthenticated())) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }

  const permission = to.meta?.permission;
  if (!isPublicRoute && typeof permission === 'string') {
    try {
      await Promise.all([permissionInit(), userInit()]);
    } catch (e) {
      return { path: '/403' };
    }
    if (checkPermission(permission) !== true) {
      return { path: '/403' };
    }
  }
});

export default router;
