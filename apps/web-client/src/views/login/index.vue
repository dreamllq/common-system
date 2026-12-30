<template>
  <div class='login'>
    <aside class='login__brand'>
      <div class='login__brand-head'>
        <span class='login__logo'>控</span>
        <span>管理控制台</span>
      </div>
      <div class='login__brand-body'>
        <h1>统一账号、权限与审计</h1>
        <p>一套账号登录所有系统，角色带访问条件与数据范围，每一次越权与口令变更都有记录。</p>
        <ul class='login__points'>
          <li>会话可吊销，异常登录自动锁定</li>
          <li>按角色与数据范围授权，接口默认拒绝</li>
          <li>敏感字段脱敏，高危操作二次验证</li>
        </ul>
      </div>
      <div class='login__brand-foot'>
        仅限授权人员使用，所有操作都会被记录
      </div>
    </aside>

    <main class='login__main'>
      <el-card class='login__card'>
        <h2 class='login__title'>
          登录
        </h2>
        <p class='login__subtitle'>
          使用管理员分配的账号，或已绑定的第三方账号
        </p>
        <el-tabs
          v-model='activeName'
          stretch>
          <el-tab-pane
            label='用户名密码登录'
            name='login'>
            <el-form
              label-position='top'
              @submit.prevent='onAdminUserSubmit'>
              <el-form-item label='用户名'>
                <el-input
                  v-model='adminUserForm.username'
                  autocomplete='username'
                  placeholder='请输入用户名'
                  clearable />
              </el-form-item>
              <el-form-item label='密码'>
                <el-input
                  v-model='adminUserForm.password'
                  type='password'
                  show-password
                  autocomplete='current-password'
                  placeholder='请输入密码' />
              </el-form-item>
              <el-form-item>
                <el-button
                  class='login__submit'
                  type='primary'
                  @click='onAdminUserSubmit'>
                  确认
                </el-button>
              </el-form-item>
            </el-form>
          </el-tab-pane>
          <el-tab-pane
            label='手机验证码登录'
            name='loginBySmsCode'>
            <el-form label-position='top'>
              <el-form-item label='手机号'>
                <el-input
                  v-model='loginSmsCodeForm.mobile'
                  placeholder='请输入手机号' />
              </el-form-item>
              <el-form-item label='验证码'>
                <div class='login__code'>
                  <el-input
                    v-model='loginSmsCodeForm.code'
                    placeholder='请输入验证码' />
                  <el-button
                    plain
                    type='primary'
                    @click='onGetCode'>
                    获取验证码
                  </el-button>
                </div>
              </el-form-item>
              <el-form-item>
                <el-button
                  class='login__submit'
                  type='primary'
                  @click='onSmsCodeLogin'>
                  确认
                </el-button>
              </el-form-item>
            </el-form>
          </el-tab-pane>
        </el-tabs>
        <div
          v-if='thirdParty.length > 0'
          class='login__third-party'>
          <el-divider>
            其它登录方式
          </el-divider>
          <div class='login__providers'>
            <el-button
              v-for='item in thirdParty'
              :key='item.provider'
              size='large'
              @click='onThirdParty(item)'>
              {{ item.name }} 登录
            </el-button>
          </div>
        </div>
      </el-card>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onBeforeMount, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { cookieAuthHeaders, markAuthenticatedFor } from '@/services/auth-session';
import { AuthService, SmsService } from '@/services/api';
import { ElMessage } from 'element-plus';
import { InterfaceError } from '@/services/error-definition';
import { callbackNotice, enabledProviders, type EnabledProvider, redirectTo, sortedProviders } from '@/services/third-party';

const activeName = ref('login');
const route = useRoute();

const homeBase = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const homeFor = (redirect: unknown): string =>
  typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : homeBase;

const thirdParty = ref<EnabledProvider[]>([]);

onBeforeMount(async () => {
  const notice = callbackNotice(route.query as Record<string, unknown>);
  if (notice) {
    if (notice.type === 'success') {
      ElMessage.success(notice.text);
    } else {
      ElMessage.error(notice.text);
    }
  }
  thirdParty.value = sortedProviders(enabledProviders((await AuthService.identityProviders()).data?.data ?? []));
});

const onThirdParty = async (item: EnabledProvider) => {
  const started = await AuthService.identityAuthorizeUrl({ path: { provider: item.provider as 'wechat' | 'qq' | 'dingtalk' | 'feishu' }, query: { returnTo: homeBase } });
  const url = started.data?.data?.url;
  if (url) {
    redirectTo(url);
  }
};

const adminUserForm = reactive({
  username: '',
  password: ''
});

const loginSmsCodeForm = reactive({
  mobile: '',
  code: ''
});

const onAdminUserSubmit = async () => {
  try {
    const res = await AuthService.login({
      headers: cookieAuthHeaders(),
      body: {
        password: adminUserForm.password,
        username: adminUserForm.username
      }
    });
    markAuthenticatedFor(res.data?.data.expires_in ?? 0);
    const redirect = route.query.redirect;
    window.location.href = homeFor(redirect);
  } catch (e) {
    ElMessage.error(e instanceof InterfaceError ? e.message : '用户名或密码错误');
  }
};

const onGetCode = async () => {
  await SmsService.sendCode({
    path: {
      phone: loginSmsCodeForm.mobile,
      type: 'login' 
    }
  });
  ElMessage.success('验证码已发送');
};

const onSmsCodeLogin = async() => {
  try {
    const res = await AuthService.loginBySmsCode({
      headers: cookieAuthHeaders(),
      body: {
        code: loginSmsCodeForm.code,
        mobile: loginSmsCodeForm.mobile
      }
    });
    markAuthenticatedFor(res.data?.data.expires_in ?? 0);
    const redirect = route.query.redirect;
    window.location.href = homeFor(redirect);
  } catch (e) {
    ElMessage.error(e instanceof InterfaceError ? e.message : '验证码错误或已过期');
  }
};
</script>

<style lang="scss" scoped>
.login {
  display: flex;
  min-height: 100%;
  background: var(--color-bg);
}

.login__brand {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  max-width: 560px;
  padding: var(--space-8) var(--space-10);
  background:
    radial-gradient(circle at 20% 10%, var(--color-brand-glow), transparent 45%),
    var(--color-neutral-900);
  color: var(--color-neutral-100);
}

.login__brand-head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-weight: var(--font-weight-semibold);
}

.login__logo {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-md);
  background: var(--color-brand-600);
}

.login__brand-body {
  h1 {
    max-width: 360px;
    font-size: var(--font-size-2xl);
    line-height: var(--line-height-tight);
    color: var(--color-neutral-0);
  }

  p {
    max-width: 400px;
    margin-top: var(--space-3);
    color: var(--color-neutral-300);
  }
}

.login__points {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: var(--space-6) 0 0;
  padding: 0;
  list-style: none;
  color: var(--color-neutral-300);
  font-size: var(--font-size-sm);

  li::before {
    margin-right: var(--space-2);
    color: var(--color-brand-400);
    content: '•';
  }
}

.login__brand-foot {
  color: var(--color-neutral-400);
  font-size: var(--font-size-xs);
}

.login__main {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: var(--space-8);
}

.login__card {
  width: 100%;
  max-width: 440px;
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-md);

  :deep(.el-card__body) {
    padding: var(--space-8) var(--space-8) var(--space-6);
  }
}

.login__title {
  font-size: var(--font-size-2xl);
}

.login__subtitle {
  margin: var(--space-1) 0 var(--space-5);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.login__submit {
  width: 100%;
  height: 40px;
}

.login__code {
  display: flex;
  gap: var(--space-2);
  width: 100%;
}

.login__third-party {
  margin-top: var(--space-2);
}

.login__providers {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
}

@media (max-width: 992px) {
  .login__brand {
    display: none;
  }

  .login__main {
    padding: var(--space-5);
  }
}
</style>
