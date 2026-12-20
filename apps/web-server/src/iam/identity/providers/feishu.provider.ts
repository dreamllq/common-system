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
  authorize: 'https://accounts.feishu.cn/open-apis/authen/v1/authorize',
  token: 'https://open.feishu.cn/open-apis/authen/v2/oauth/token',
  user: 'https://open.feishu.cn/open-apis/authen/v1/user_info',
};

const data = (body: Record<string, unknown>): Record<string, unknown> =>
  body.data && typeof body.data === 'object'
    ? (body.data as Record<string, unknown>)
    : body;

export class FeishuIdentityProvider implements IdentityProvider {
  readonly kind: IdentityProviderKind = 'feishu';
  readonly label = '飞书';
  readonly defaultEndpoints = ENDPOINTS;

  constructor(private readonly http: IdentityHttp) {}

  authorizationUrl(
    settings: ProviderSettings,
    request: AuthorizationRequest,
  ): string {
    return buildUrl(settings.endpoints?.authorize ?? ENDPOINTS.authorize, {
      client_id: settings.clientId,
      redirect_uri: request.redirectUri,
      scope: settings.scopes || 'contact:user.base:readonly',
      state: request.state,
    });
  }

  async exchange(
    settings: ProviderSettings,
    request: ExchangeRequest,
  ): Promise<IdentityProfile> {
    const token = assertOk(
      this.kind,
      '换取 user_access_token',
      await this.http({
        method: 'POST',
        url: settings.endpoints?.token ?? ENDPOINTS.token,
        json: {
          grant_type: 'authorization_code',
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          code: request.code,
          redirect_uri: request.redirectUri,
        },
        headers: { 'content-type': 'application/json' },
      }),
      (body) =>
        Number(body.code) !== 0 && Number(body.error_code) !== 0
          ? `${String(body.code ?? body.error_code ?? '')} ${String(body.msg ?? body.error_description ?? '')}`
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
    const user = data(
      assertOk(
        this.kind,
        '读取用户信息',
        await this.http({
          method: 'GET',
          url: settings.endpoints?.user ?? ENDPOINTS.user,
          headers: { authorization: `Bearer ${accessToken}` },
        }),
        (body) =>
          Number(body.code) !== 0
            ? `${String(body.code ?? '')} ${String(body.msg ?? '')}`
            : null,
      ),
    );
    const openId = typeof user.open_id === 'string' ? user.open_id : '';
    const unionId = typeof user.union_id === 'string' ? user.union_id : null;
    if (!openId && !unionId) {
      throw new IdentityExchangeError(
        this.kind,
        'exchangeFailed',
        '第三方接口没有返回 open_id 或 union_id',
      );
    }
    return {
      openId: openId || unionId!,
      unionId,
      nickname: typeof user.name === 'string' ? user.name : null,
      avatar: typeof user.avatar_url === 'string' ? user.avatar_url : null,
    };
  }
}
