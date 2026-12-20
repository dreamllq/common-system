import {
  IdentityExchangeError,
  assertOk,
  buildUrl,
  type IdentityHttp,
} from '../identity-http';
import type {
  AuthorizationRequest,
  ExchangeRequest,
  IdentityProfile,
  IdentityProvider,
  IdentityProviderKind,
  ProviderEndpoints,
  ProviderSettings,
} from '../identity-provider';

const ENDPOINTS: ProviderEndpoints = {
  authorize: 'https://open.weixin.qq.com/connect/qrconnect',
  token: 'https://api.weixin.qq.com/sns/oauth2/access_token',
  user: 'https://api.weixin.qq.com/sns/userinfo',
};

export class WechatWebIdentityProvider implements IdentityProvider {
  readonly kind: IdentityProviderKind = 'wechat';
  readonly label = '微信';
  readonly defaultEndpoints = ENDPOINTS;

  constructor(private readonly http: IdentityHttp) {}

  authorizationUrl(
    settings: ProviderSettings,
    request: AuthorizationRequest,
  ): string {
    const authorize = settings.endpoints?.authorize ?? ENDPOINTS.authorize;
    return `${buildUrl(authorize, {
      appid: settings.clientId,
      redirect_uri: request.redirectUri,
      response_type: 'code',
      scope: settings.scopes || 'snsapi_login',
      state: request.state,
    })}#wechat_redirect`;
  }

  async exchange(
    settings: ProviderSettings,
    request: ExchangeRequest,
  ): Promise<IdentityProfile> {
    const token = assertOk(
      this.kind,
      '换取 access_token',
      await this.http({
        method: 'GET',
        url: settings.endpoints?.token ?? ENDPOINTS.token,
        query: {
          appid: settings.clientId,
          secret: settings.clientSecret,
          code: request.code,
          grant_type: 'authorization_code',
        },
      }),
      (body) =>
        body.errcode !== undefined && body.errcode !== 0
          ? `${body.errcode} ${String(body.errmsg ?? '')}`
          : null,
    );
    const openId = String(token.openid ?? '');
    if (!token.access_token || !openId) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 openid（换取 access_token）',
      );
    }
    const details = await this.details(
      settings,
      String(token.access_token),
      openId,
    );
    return {
      openId,
      unionId: typeof token.unionid === 'string' ? token.unionid : null,
      ...details,
    };
  }

  private async details(
    settings: ProviderSettings,
    accessToken: string,
    openId: string,
  ): Promise<Pick<IdentityProfile, 'nickname' | 'avatar'>> {
    try {
      const user = assertOk(
        this.kind,
        '读取用户信息',
        await this.http({
          method: 'GET',
          url: settings.endpoints?.user ?? ENDPOINTS.user,
          query: { access_token: accessToken, openid: openId },
        }),
        (body) =>
          body.errcode !== undefined && body.errcode !== 0
            ? `${body.errcode} ${String(body.errmsg ?? '')}`
            : null,
      );
      return {
        nickname: typeof user.nickname === 'string' ? user.nickname : null,
        avatar: typeof user.headimgurl === 'string' ? user.headimgurl : null,
      };
    } catch {
      return { nickname: null, avatar: null };
    }
  }
}
