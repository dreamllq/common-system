import { describe, expect, it, vi } from 'vitest';
import type { IdentityHttpRequest } from './identity-http';
import { IdentityExchangeError } from './identity-http';
import { createIdentityProviders } from './providers/index';
import type { IdentityProfile, ProviderSettings } from './identity-provider';

const settings: ProviderSettings = {
  clientId: 'app-1',
  clientSecret: 'secret-1',
  scopes: '',
  endpoints: null,
};

function fakeHttp(
  routes: Record<
    string,
    { status?: number; body: string | Record<string, unknown> }
  >,
) {
  const calls: IdentityHttpRequest[] = [];
  const http = vi.fn(async (request: IdentityHttpRequest) => {
    calls.push(request);
    const key = Object.keys(routes).find((pattern) =>
      request.url.includes(pattern),
    );
    if (!key) {
      return { status: 404, contentType: '', data: '' };
    }
    const route = routes[key];
    const data =
      typeof route.body === 'string' ? route.body : JSON.stringify(route.body);
    return {
      status: route.status ?? 200,
      contentType: 'application/json',
      data,
    };
  });
  return { http, calls };
}

const expectIdentityError = async (
  call: Promise<IdentityProfile>,
  part: string,
) => {
  let caught: unknown;
  try {
    await call;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(IdentityExchangeError);
  expect((caught as IdentityExchangeError).message).toContain(part);
};

describe('identity providers', () => {
  const redirect = {
    redirectUri: 'http://127.0.0.1/api/auth/identity/x/callback',
    state: 'state-1',
  };

  it('offers the four providers with their default endpoints', () => {
    const providers = createIdentityProviders();
    expect(Object.keys(providers)).toEqual([
      'wechat',
      'qq',
      'dingtalk',
      'feishu',
    ]);
    expect(providers.qq.defaultEndpoints.user).toBe(
      'https://graph.qq.com/user/get_user_info',
    );
    expect(providers.dingtalk.defaultEndpoints.authorize).toBe(
      'https://login.dingtalk.com/oauth2/auth',
    );
    expect(providers.feishu.defaultEndpoints.token).toBe(
      'https://open.feishu.cn/open-apis/authen/v2/oauth/token',
    );
    expect(providers.wechat.defaultEndpoints.authorize).toBe(
      'https://open.weixin.qq.com/connect/qrconnect',
    );
  });

  describe('wechat website app', () => {
    it('builds a qr connect url and reads openid, unionid and the profile', async () => {
      const fake = fakeHttp({
        '/sns/oauth2/access_token': {
          body: {
            access_token: 'at',
            openid: 'openid-1',
            unionid: 'union-1',
            errcode: 0,
          },
        },
        '/sns/userinfo': {
          body: { nickname: '小明', headimgurl: 'https://q.qhimg.com/a.png' },
        },
      });
      const provider = createIdentityProviders(fake.http).wechat;

      const url = provider.authorizationUrl(settings, redirect);
      expect(url).toContain('appid=app-1');
      expect(url).toContain('scope=snsapi_login');
      expect(url.endsWith('#wechat_redirect')).toBe(true);
      expect(url).toContain(
        `redirect_uri=${encodeURIComponent(redirect.redirectUri)}`,
      );

      await expect(
        provider.exchange(settings, {
          code: 'c1',
          redirectUri: redirect.redirectUri,
        }),
      ).resolves.toEqual({
        openId: 'openid-1',
        unionId: 'union-1',
        nickname: '小明',
        avatar: 'https://q.qhimg.com/a.png',
      });
    });

    it('still logs in when the profile cannot be read and fails when the code is refused', async () => {
      const refused = createIdentityProviders(
        fakeHttp({
          '/sns/oauth2/access_token': {
            body: { errcode: 40029, errmsg: 'invalid code' },
          },
        }).http,
      ).wechat;
      await expectIdentityError(
        refused.exchange(settings, {
          code: 'bad',
          redirectUri: redirect.redirectUri,
        }),
        'invalid code',
      );

      const noProfile = createIdentityProviders(
        fakeHttp({
          '/sns/oauth2/access_token': {
            body: 'access_token=at&openid=openid-2',
          },
          '/sns/userinfo': { status: 500, body: 'boom' },
        }).http,
      ).wechat;
      await expect(
        noProfile.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
      ).resolves.toMatchObject({ openId: 'openid-2', nickname: null });
    });
  });

  describe('qq', () => {
    const profile = async (token: string) =>
      createIdentityProviders(
        fakeHttp({
          '/oauth2.0/token': { body: token },
          '/oauth2.0/me': {
            body: 'callback( {"client_id":"app-1","openid":"qq-open"} );',
          },
          '/user/get_user_info': {
            body: {
              ret: 0,
              nickname: 'Q用户',
              figureurl_qq_1: 'small',
              figureurl_qq_2: 'big',
            },
          },
        }).http,
      ).qq.exchange(settings, { code: 'c', redirectUri: redirect.redirectUri });

    it('builds the authorize url and reads the account from a json or a form encoded answer', async () => {
      const url = createIdentityProviders().qq.authorizationUrl(
        settings,
        redirect,
      );
      expect(url).toContain('client_id=app-1');
      expect(url).toContain('scope=get_user_info');

      await expect(
        profile('{"access_token":"at","expires_in":1}'),
      ).resolves.toEqual({
        openId: 'qq-open',
        unionId: null,
        nickname: 'Q用户',
        avatar: 'big',
      });
      await expect(
        profile('access_token=at&expires_in=7776000'),
      ).resolves.toMatchObject({ openId: 'qq-open' });
    });

    it('fails when the token is refused', async () => {
      const provider = createIdentityProviders(
        fakeHttp({
          '/oauth2.0/token': {
            body: { error: 100016, error_description: 'code expired' },
          },
        }).http,
      ).qq;
      await expectIdentityError(
        provider.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
        'code expired',
      );
    });
  });

  describe('dingtalk', () => {
    const routes = {
      '/oauth2/userAccessToken': {
        body: { expireIn: 7200, accessToken: 'dt-at', refreshToken: 'r' },
      },
      '/contact/users/me': {
        body: {
          nick: '钉钉用户',
          avatarUrl: 'https://static.dingtalk.com/a.png',
          openId: 'dt-open',
          unionId: 'dt-union',
        },
      },
    };

    it('builds the authorize url and posts the code as json with the access token header on the profile call', async () => {
      const fake = fakeHttp(routes);
      const provider = createIdentityProviders(fake.http).dingtalk;

      const url = provider.authorizationUrl(settings, redirect);
      expect(url).toContain('client_id=app-1');
      expect(url).toContain('scope=openid+contact');

      await expect(
        provider.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
      ).resolves.toEqual({
        openId: 'dt-open',
        unionId: 'dt-union',
        nickname: '钉钉用户',
        avatar: 'https://static.dingtalk.com/a.png',
      });
      expect(fake.calls[0]).toMatchObject({
        method: 'POST',
        json: {
          clientId: 'app-1',
          clientSecret: 'secret-1',
          code: 'c',
          grantType: 'authorization_code',
        },
      });
      expect(fake.calls[1].headers).toEqual({
        'x-acs-dingtalk-access-token': 'dt-at',
      });
    });

    it('falls back to the union id when the open id is missing and fails on a refused code', async () => {
      const onlyUnion = createIdentityProviders(
        fakeHttp({
          ...routes,
          '/contact/users/me': { body: { unionId: 'u-only', nick: 'n' } },
        }).http,
      ).dingtalk;
      await expect(
        onlyUnion.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
      ).resolves.toMatchObject({ openId: 'u-only', unionId: 'u-only' });

      const refused = createIdentityProviders(
        fakeHttp({
          '/oauth2/userAccessToken': {
            status: 400,
            body: { code: 'invalidParameter', message: 'code invalid' },
          },
        }).http,
      ).dingtalk;
      await expectIdentityError(
        refused.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
        'invalidParameter',
      );
    });
  });

  describe('feishu', () => {
    const routes = {
      '/authen/v2/oauth/token': {
        body: { code: 0, access_token: 'fs-at', expires_in: 7200 },
      },
      '/authen/v1/user_info': {
        body: {
          code: 0,
          data: {
            name: '飞书用户',
            avatar_url: 'https://s1.fs.com/a.png',
            open_id: 'fs-open',
            union_id: 'fs-union',
          },
        },
      },
    };

    it('builds the authorize url and reads the wrapped profile', async () => {
      const fake = fakeHttp(routes);
      const provider = createIdentityProviders(fake.http).feishu;

      const url = provider.authorizationUrl(settings, redirect);
      expect(url).toContain('client_id=app-1');
      expect(url).toContain('scope=contact%3Auser.base%3Areadonly');

      await expect(
        provider.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
      ).resolves.toEqual({
        openId: 'fs-open',
        unionId: 'fs-union',
        nickname: '飞书用户',
        avatar: 'https://s1.fs.com/a.png',
      });
      expect(fake.calls[0].json).toMatchObject({
        grant_type: 'authorization_code',
        client_id: 'app-1',
        client_secret: 'secret-1',
        code: 'c',
      });
      expect(fake.calls[1].headers).toEqual({ authorization: 'Bearer fs-at' });
    });

    it('fails on a refused code', async () => {
      const refused = createIdentityProviders(
        fakeHttp({
          '/authen/v2/oauth/token': {
            body: { code: 20001, msg: 'invalid grant' },
          },
        }).http,
      ).feishu;
      await expectIdentityError(
        refused.exchange(settings, {
          code: 'c',
          redirectUri: redirect.redirectUri,
        }),
        'invalid grant',
      );
    });
  });

  it('lets a configuration point the provider at other endpoints', async () => {
    const fake = fakeHttp({
      '/fake/token': { body: 'access_token=at' },
      '/fake/me': { body: '{"openid":"fake-open"}' },
      '/fake/user': { body: { ret: 0, nickname: 'fake' } },
    });
    const provider = createIdentityProviders(fake.http).qq;

    const url = provider.authorizationUrl(
      {
        ...settings,
        endpoints: { authorize: 'http://127.0.0.1:9/fake/authorize' },
      },
      redirect,
    );
    expect(url).toContain('http://127.0.0.1:9/fake/authorize');

    await expect(
      provider.exchange(
        {
          ...settings,
          endpoints: {
            token: 'http://127.0.0.1:9/fake/token',
            openid: 'http://127.0.0.1:9/fake/me',
            user: 'http://127.0.0.1:9/fake/user',
          },
        },
        { code: 'c', redirectUri: redirect.redirectUri },
      ),
    ).resolves.toMatchObject({ openId: 'fake-open', nickname: 'fake' });
    expect(fake.calls.map((call) => call.url)).toEqual([
      'http://127.0.0.1:9/fake/token',
      'http://127.0.0.1:9/fake/me',
      'http://127.0.0.1:9/fake/user',
    ]);
  });
});
