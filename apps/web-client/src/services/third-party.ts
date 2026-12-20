export const PROVIDER_LABELS: Record<string, string> = {
  wechat: '微信',
  qq: 'QQ',
  dingtalk: '钉钉',
  feishu: '飞书'
};

export const providerLabel = (provider: string): string => PROVIDER_LABELS[provider] ?? provider;

export type EnabledProvider = { provider: string; name: string };

export const sortedProviders = (providers: EnabledProvider[]): EnabledProvider[] =>
  [...providers].sort((a, b) => Object.keys(PROVIDER_LABELS).indexOf(a.provider) - Object.keys(PROVIDER_LABELS).indexOf(b.provider));

/** The browser has to go to the platform itself, so a plain navigation replaces the page. */
export const redirectTo = (url: string): void => {
  window.location.href = url;
};

export const callbackNotice = (query: Record<string, unknown>): { type: 'success' | 'error'; text: string } | null => {
  if (typeof query.error === 'string' && query.error.length > 0) {
    return { type: 'error', text: typeof query.message === 'string' && query.message.length > 0 ? query.message : `第三方登录失败（${query.error}）` };
  }
  if (typeof query.bound === 'string' && query.bound.length > 0) {
    return { type: 'success', text: `已绑定${providerLabel(query.bound)}账号` };
  }
  return null;
};

export interface ProviderView {
  provider: string;
  name: string;
  enabled: boolean;
  clientId: string;
  secretSet: boolean;
  scopes: string;
  autoRegister: boolean;
  redirectUri: string;
  endpoints: Record<string, string> | null;
}

export interface MyIdentity {
  id: string;
  provider: string;
  account: string;
  nickname: string | null;
  avatar: string | null;
  createDate: string;
}

export const providerViews = (data: unknown): ProviderView[] => data as ProviderView[];
export const enabledProviders = (data: unknown): EnabledProvider[] => data as EnabledProvider[];
export const myIdentities = (data: unknown): MyIdentity[] => data as MyIdentity[];
