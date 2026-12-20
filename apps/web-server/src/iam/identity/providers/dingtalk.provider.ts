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
  authorize: 'https://login.dingtalk.com/oauth2/auth',
  token: 'https://api.dingtalk.com/v1.0/oauth2/userAccessToken',
  user: 'https://api.dingtalk.com/v1.0/contact/users/me',
};

export class DingTalkIdentityProvider implements IdentityProvider {
  readonly kind: IdentityProviderKind = 'dingtalk';
  readonly label = '钉钉';
  readonly defaultEndpoints = ENDPOINTS;

  constructor(private readonly http: IdentityHttp) {}

  authorizationUrl(
    settings: ProviderSettings,
    request: AuthorizationRequest,
  ): string {
    return buildUrl(settings.endpoints?.authorize ?? ENDPOINTS.authorize, {
      redirect_uri: request.redirectUri,
      response_type: 'code',
      client_id: settings.clientId,
      scope: settings.scopes || 'openid contact',
      state: request.state,
      prompt: 'consent',
    });
  }

  async exchange(
    settings: ProviderSettings,
    request: ExchangeRequest,
  ): Promise<IdentityProfile> {
    const token = assertOk(
      this.kind,
      '换取 accessToken',
      await this.http({
        method: 'POST',
        url: settings.endpoints?.token ?? ENDPOINTS.token,
        json: {
          clientId: settings.clientId,
          clientSecret: settings.clientSecret,
          code: request.code,
          grantType: 'authorization_code',
        },
        headers: { 'content-type': 'application/json' },
      }),
      (body) =>
        body.code ? `${String(body.code)} ${String(body.message ?? '')}` : null,
    );
    const accessToken = String(token.accessToken ?? '');
    if (!accessToken) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 accessToken',
      );
    }
    const user = assertOk(
      this.kind,
      '读取用户信息',
      await this.http({
        method: 'GET',
        url: settings.endpoints?.user ?? ENDPOINTS.user,
        headers: { 'x-acs-dingtalk-access-token': accessToken },
      }),
      (body) =>
        body.code ? `${String(body.code)} ${String(body.message ?? '')}` : null,
    );
    const openId = String(user.openId ?? '');
    const unionId = typeof user.unionId === 'string' ? user.unionId : null;
    if (!openId && !unionId) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 openId 或 unionId',
      );
    }
    return {
      openId: openId || unionId!,
      unionId,
      nickname: typeof user.nick === 'string' ? user.nick : null,
      avatar: typeof user.avatarUrl === 'string' ? user.avatarUrl : null,
    };
  }
}
