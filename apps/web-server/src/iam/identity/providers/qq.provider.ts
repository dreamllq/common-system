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
  authorize: 'https://graph.qq.com/oauth2.0/authorize',
  token: 'https://graph.qq.com/oauth2.0/token',
  openid: 'https://graph.qq.com/oauth2.0/me',
  user: 'https://graph.qq.com/user/get_user_info',
};

export class QqIdentityProvider implements IdentityProvider {
  readonly kind: IdentityProviderKind = 'qq';
  readonly label = 'QQ';
  readonly defaultEndpoints = ENDPOINTS;

  constructor(private readonly http: IdentityHttp) {}

  authorizationUrl(
    settings: ProviderSettings,
    request: AuthorizationRequest,
  ): string {
    return buildUrl(settings.endpoints?.authorize ?? ENDPOINTS.authorize, {
      response_type: 'code',
      client_id: settings.clientId,
      redirect_uri: request.redirectUri,
      state: request.state,
      scope: settings.scopes || 'get_user_info',
    });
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
          grant_type: 'authorization_code',
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          code: request.code,
          redirect_uri: request.redirectUri,
          fmt: 'json',
        },
      }),
      (body) =>
        body.error
          ? `${String(body.error)} ${String(body.error_description ?? '')}`
          : null,
    );
    const accessToken = String(token.access_token ?? '');
    if (!accessToken) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 access_token',
      );
    }
    const me = assertOk(
      this.kind,
      '读取 openid',
      await this.http({
        method: 'GET',
        url: settings.endpoints?.openid ?? ENDPOINTS.openid,
        query: { access_token: accessToken, fmt: 'json' },
      }),
      (body) =>
        body.error
          ? `${String(body.error)} ${String(body.error_description ?? '')}`
          : null,
    );
    const openId = String(me.openid ?? '');
    if (!openId) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 openid',
      );
    }
    const user = assertOk(
      this.kind,
      '读取用户信息',
      await this.http({
        method: 'GET',
        url: settings.endpoints?.user ?? ENDPOINTS.user,
        query: {
          access_token: accessToken,
          oauth_consumer_key: settings.clientId,
          openid: openId,
        },
      }),
      (body) =>
        Number(body.ret) !== 0
          ? `${String(body.ret ?? '')} ${String(body.msg ?? '')}`
          : null,
    );
    return {
      openId,
      unionId: null,
      nickname: typeof user.nickname === 'string' ? user.nickname : null,
      avatar:
        typeof user.figureurl_qq_2 === 'string'
          ? user.figureurl_qq_2
          : typeof user.figureurl_qq_1 === 'string'
            ? user.figureurl_qq_1
            : null,
    };
  }
}
