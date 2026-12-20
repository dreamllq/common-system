import { defaultIdentityHttp, type IdentityHttp } from '../identity-http';
import type {
  IdentityProvider,
  IdentityProviderKind,
} from '../identity-provider';
import { DingTalkIdentityProvider } from './dingtalk.provider';
import { FeishuIdentityProvider } from './feishu.provider';
import { QqIdentityProvider } from './qq.provider';
import { WechatWebIdentityProvider } from './wechat-web.provider';

export const createIdentityProviders = (
  http: IdentityHttp = defaultIdentityHttp,
): Record<IdentityProviderKind, IdentityProvider> => ({
  wechat: new WechatWebIdentityProvider(http),
  qq: new QqIdentityProvider(http),
  dingtalk: new DingTalkIdentityProvider(http),
  feishu: new FeishuIdentityProvider(http),
});

export {
  DingTalkIdentityProvider,
  FeishuIdentityProvider,
  QqIdentityProvider,
  WechatWebIdentityProvider,
};
