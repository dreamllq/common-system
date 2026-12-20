<template>
  <div>
    <el-row justify='center'>
      <el-card style='width: 500px;position: fixed; top: 50%; transform: translateX(0) translateY(-50%);'>
        <template #header>
          <div class='card-header'>
            <span>登录</span>
          </div>
        </template>
        <el-tabs
          v-model='activeName'
        >
          <el-tab-pane label='用户名密码登录' name='login'>
            <el-form label-position='top'>
              <el-form-item label='用户名'>
                <el-input v-model='adminUserForm.username' clearable />
              </el-form-item>
              <el-form-item label='密码'>
                <el-input v-model='adminUserForm.password' type='password' clearable />
              </el-form-item>
              <el-form-item>
                <el-button @click='onAdminUserSubmit'>
                  确认
                </el-button>
              </el-form-item>
            </el-form>
          </el-tab-pane>
          <el-tab-pane label='手机验证码登录' name='loginBySmsCode'>
            <el-form label-position='top'>
              <el-form-item label='手机号'>
                <el-input v-model='loginSmsCodeForm.mobile' />
              </el-form-item>
              <el-form-item label='验证码'>
                <el-input v-model='loginSmsCodeForm.code'>
                  <template #append>
                    <el-button @click='onGetCode'>
                      获取验证码
                    </el-button>
                  </template>
                </el-input>
              </el-form-item>
              <el-form-item>
                <el-button @click='onSmsCodeLogin'>
                  确认
                </el-button>
              </el-form-item>
            </el-form>
          </el-tab-pane>
        </el-tabs>
        <div
          v-if='thirdParty.length > 0'
          class='third-party'>
          <el-divider>其它登录方式</el-divider>
          <el-button
            v-for='item in thirdParty'
            :key='item.provider'
            @click='onThirdParty(item)'>
            {{ item.name }} 登录
          </el-button>
        </div>
      </el-card>
    </el-row>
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
  const started = await AuthService.identityAuthorizeUrl({ path: { provider: item.provider as 'wechat' | 'qq' | 'dingtalk' | 'feishu' }, query: { returnTo: `${import.meta.env.BASE_URL}` } });
  const url = started.data?.data?.url;
  if (url) {
    redirectTo(url);
  }
};

const adminUserForm = reactive({
  username: 'admin',
  password: '123456'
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
    window.location.href = typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/web';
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
    window.location.href = typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/web';
  } catch (e) {
    ElMessage.error(e instanceof InterfaceError ? e.message : '验证码错误或已过期');
  }
};
</script>

<style lang="scss" scoped>

</style>