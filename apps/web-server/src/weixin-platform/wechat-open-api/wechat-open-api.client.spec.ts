import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Mock } from 'vitest';
import { createHash } from 'crypto';
import { WechatOpenApiClient, type WechatHttp, type WechatOAuthToken, type WechatOAuthTokenStore } from './wechat-open-api.client';
import { WechatOpenApiError } from './wechat-open-api.error';

const API = 'https://api.weixin.qq.com';
const TOKEN_URL = `${API}/cgi-bin/token?grant_type=client_credential&appid=wx1&secret=secret`;

function jsonResponse(body: unknown, status = 200) {
  return { status, contentType: 'application/json', data: Buffer.from(JSON.stringify(body)) };
}

interface Token {
  accessToken: string;
  expireTime: number;
}

function createClient() {
  const http = vi.fn() as WechatHttp & Mock;
  let stored: Token | null = null;
  const tokenStore = {
    get: vi.fn(async () => stored ?? undefined),
    set: vi.fn(async (value: Token | null) => {
      stored = value;
    })
  };
  const client = new WechatOpenApiClient('wx1', 'secret', { http, tokenStore });
  const cache = (accessToken: string) => {
    stored = { accessToken, expireTime: Date.now() + 60_000 };
  };
  return { client, http, tokenStore, cache };
}

function oauthStore() {
  const tokens = new Map<string, WechatOAuthToken>();
  const store = {
    get: vi.fn(async (openid: string) => tokens.get(openid)),
    set: vi.fn(async (openid: string, token: WechatOAuthToken | null) => {
      if (token === null) {
        tokens.delete(openid);
      } else {
        tokens.set(openid, token);
      }
    })
  };
  return store;
}

function urls(http: Mock): string[] {
  return http.mock.calls.map(call => call[1]);
}

function bodyOf(call: unknown[]): unknown {
  return JSON.parse((call[2] as string | undefined) ?? 'null');
}

describe('WechatOpenApiClient access token', () => {
  let client: WechatOpenApiClient;
  let http: Mock;
  let tokenStore: { get: Mock; set: Mock };

  beforeEach(() => {
    ({ client, http, tokenStore } = createClient());
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reuses a cached token until it expires without calling the api', async () => {
    http.mockResolvedValue(jsonResponse({ access_token: 'fresh', expires_in: 7200 }));

    const first = await client.ensureAccessToken();
    const again = await client.ensureAccessToken();

    expect(first).toEqual({ accessToken: 'fresh', expireTime: Date.now() + 7190 * 1000 });
    expect(again).toEqual(first);
    expect(http).toHaveBeenCalledTimes(1);
    expect(http.mock.calls[0][0]).toBe('GET');
    expect(http.mock.calls[0][1]).toBe(TOKEN_URL);
    expect(tokenStore.set).toHaveBeenCalledWith(first);
  });

  it('fetches a new token once the cached one expired', async () => {
    http
      .mockResolvedValueOnce(jsonResponse({ access_token: 'first', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ access_token: 'second', expires_in: 7200 }));

    await client.ensureAccessToken();
    vi.setSystemTime(new Date('2026-01-01T02:00:00Z'));

    await expect(client.ensureAccessToken()).resolves.toMatchObject({ accessToken: 'second' });
    expect(http).toHaveBeenCalledTimes(2);
  });

  it('passes the errcode of the token endpoint through as a 400', async () => {
    http.mockResolvedValue(jsonResponse({ errcode: 40125, errmsg: 'invalid appsecret' }));

    const error = await client.ensureAccessToken().catch(e => e);

    expect(error).toBeInstanceOf(WechatOpenApiError);
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toEqual({ message: 'invalid appsecret', code: '9140125' });
    expect(tokenStore.set).not.toHaveBeenCalled();
  });
});

describe('WechatOpenApiClient requests', () => {
  let client: WechatOpenApiClient;
  let http: Mock;
  let tokenStore: { get: Mock; set: Mock };
  let cache: (accessToken: string) => void;

  beforeEach(() => {
    ({ client, http, tokenStore, cache } = createClient());
    cache('at');
  });

  it('adds the access token to a get request and returns the parsed json', async () => {
    http.mockResolvedValue(jsonResponse({ errcode: 0, template_list: [{ template_id: 't1' }] }));

    await expect(client.get('template/get_all_private_template')).resolves.toEqual({
      errcode: 0,
      template_list: [{ template_id: 't1' }]
    });
    expect(http.mock.calls[0]).toEqual([ 'GET', `${API}/cgi-bin/template/get_all_private_template?access_token=at`, undefined ]);
  });

  it('sends a post request as json to mini program endpoints with the access token', async () => {
    http.mockResolvedValue(jsonResponse({ errcode: 0, key_info_list: [{ iv: 'iv' }] }));

    await expect(client.post('/wxa/business/getuserencryptkey', { openid: 'o1', sig_method: 'hmac_sha256' })).resolves.toEqual({
      errcode: 0,
      key_info_list: [{ iv: 'iv' }]
    });
    expect(http.mock.calls[0].slice(0, 2)).toEqual([ 'POST', `${API}/wxa/business/getuserencryptkey?access_token=at` ]);
    expect(bodyOf(http.mock.calls[0])).toEqual({ openid: 'o1', sig_method: 'hmac_sha256' });
  });

  it('returns a binary response with its content type', async () => {
    http.mockResolvedValue({ status: 200, contentType: 'image/png', data: Buffer.from('png') });

    await expect(client.post('/wxa/getwxacode', { path: 'pages/index/index' })).resolves.toEqual({
      contentType: 'image/png',
      buffer: Buffer.from('png')
    });
  });

  it('keeps extra query parameters', async () => {
    http.mockResolvedValue(jsonResponse({ subscribe: 1, openid: 'o1' }));

    await client.getUser('o1');

    expect(http.mock.calls[0][1]).toBe(`${API}/cgi-bin/user/info?openid=o1&lang=en&access_token=at`);
  });

  it('refreshes the token and retries once when wechat reports an expired token', async () => {
    http
      .mockResolvedValueOnce(jsonResponse({ errcode: 40001, errmsg: 'access_token expired' }))
      .mockResolvedValueOnce(jsonResponse({ access_token: 'renewed', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 0, msgid: 'ok' }));

    const result = await client.sendTemplate('o1', 'tpl', 'https://a.test/x', undefined, { a: { value: '1' } });

    expect(result).toEqual({ errcode: 0, msgid: 'ok' });
    expect(urls(http)).toEqual([
      `${API}/cgi-bin/message/template/send?access_token=at`,
      TOKEN_URL,
      `${API}/cgi-bin/message/template/send?access_token=renewed`
    ]);
    expect(tokenStore.set.mock.calls).toEqual([[null], [{ accessToken: 'renewed', expireTime: expect.any(Number) }]]);
    expect(bodyOf(http.mock.calls[2])).toEqual({ touser: 'o1', template_id: 'tpl', url: 'https://a.test/x', data: { a: { value: '1' } } });
  });

  it('does not retry other weixin errors', async () => {
    http.mockResolvedValue(jsonResponse({ errcode: 40029, errmsg: 'invalid code' }));

    const error = await client.post('/wxa/business/getuserphonenumber', { code: 'c' }).catch(e => e);

    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toEqual({ message: 'invalid code', code: '9140029' });
    expect(http).toHaveBeenCalledTimes(1);
    expect(tokenStore.set).not.toHaveBeenCalled();
  });

  it('gives up after three token refreshes', async () => {
    let tokens = 0;
    http.mockImplementation(async (method, url) => {
      if (url.startsWith(TOKEN_URL)) {
        tokens += 1;
        return jsonResponse({ access_token: `t${tokens}`, expires_in: 7200 });
      }
      return jsonResponse({ errcode: 40001, errmsg: 'expired' });
    });

    await expect(client.get('user/info', { openid: 'o1' })).rejects.toBeInstanceOf(WechatOpenApiError);

    expect(urls(http)).toEqual([
      `${API}/cgi-bin/user/info?openid=o1&access_token=at`,
      TOKEN_URL,
      `${API}/cgi-bin/user/info?openid=o1&access_token=t1`,
      TOKEN_URL,
      `${API}/cgi-bin/user/info?openid=o1&access_token=t2`,
      TOKEN_URL,
      `${API}/cgi-bin/user/info?openid=o1&access_token=t3`
    ]);
  });

  it('does not retry when the token endpoint itself fails', async () => {
    http.mockImplementation(async (method, url) =>
      url.startsWith(TOKEN_URL)
        ? jsonResponse({ errcode: 40125, errmsg: 'invalid appsecret' })
        : jsonResponse({ errcode: 40001, errmsg: 'expired' })
    );

    const error = await client.get('user/info', { openid: 'o1' }).catch(e => e);

    expect(error.getResponse()).toEqual({ message: 'invalid appsecret', code: '9140125' });
    expect(urls(http)).toEqual([`${API}/cgi-bin/user/info?openid=o1&access_token=at`, TOKEN_URL]);
  });

  it('fails when the token endpoint returns no token', async () => {
    http.mockResolvedValue(jsonResponse({ expires_in: 7200 }));

    await expect(client.getAccessToken()).rejects.toThrow('wechat api returned no access token');
    expect(tokenStore.set).not.toHaveBeenCalled();
  });

  it('fails on an unexpected http status', async () => {
    http.mockResolvedValue({ status: 502, contentType: 'text/html', data: Buffer.from('<html>bad gateway</html>') });

    await expect(client.get('user/info', { openid: 'o1' })).rejects.toThrow('wechat api responded with status 502');
  });

  it('fails on an unparsable json body', async () => {
    http.mockResolvedValue({ status: 200, contentType: 'application/json', data: Buffer.from('<html>maintenance</html>') });

    await expect(client.get('user/info', { openid: 'o1' })).rejects.toThrow('wechat api returned unparsable json');
  });
});

describe('WechatOpenApiClient endpoints', () => {
  let client: WechatOpenApiClient;
  let http: Mock;

  beforeEach(() => {
    ({ client, http } = createClient());
  });

  it('exchanges a mini program login code without an access token', async () => {
    http.mockResolvedValue(jsonResponse({ openid: 'o1', session_key: 'sk', unionid: 'u1' }));

    await expect(client.code2Session('code')).resolves.toEqual({ openid: 'o1', session_key: 'sk', unionid: 'u1' });
    expect(urls(http)).toEqual([`${API}/sns/jscode2session?appid=wx1&secret=secret&js_code=code&grant_type=authorization_code`]);
  });

  it('signs a js sdk config with a ticket that is cached', async () => {
    http
      .mockResolvedValueOnce(jsonResponse({ access_token: 'fresh', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 0, ticket: 'ticket-1', expires_in: 7200 }));

    const config = await client.getJsConfig({ debug: false, url: 'https://a.test/page?a=1', jsApiList: ['scanQRCode'] });
    const again = await client.getJsConfig({ debug: false, url: 'https://a.test/page?a=1', jsApiList: ['scanQRCode'] });

    expect(urls(http)).toEqual([
      TOKEN_URL,
      `${API}/cgi-bin/ticket/getticket?type=jsapi&access_token=fresh`
    ]);
    expect(config).toMatchObject({ debug: false, appId: 'wx1', jsApiList: ['scanQRCode'] });
    expect(config.signature).toBe(
      createHash('sha1')
        .update(`jsapi_ticket=ticket-1&noncestr=${config.nonceStr}&timestamp=${config.timestamp}&url=https://a.test/page?a=1`)
        .digest('hex')
    );
    expect(again.signature).not.toBe(config.signature);
  });

  it('deletes a private template', async () => {
    http
      .mockResolvedValueOnce(jsonResponse({ access_token: 'fresh', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 0 }));

    await client.delPrivateTemplate('tpl');

    expect(urls(http)).toEqual([TOKEN_URL, `${API}/cgi-bin/template/del_private_template?access_token=fresh`]);
    expect(bodyOf(http.mock.calls[1])).toEqual({ template_id: 'tpl' });
  });

  it('builds the sns authorize url', () => {
    expect(client.getAuthorizeURL('https://a.test/cb?x=1', 'state', 'snsapi_userinfo')).toBe(
      'https://open.weixin.qq.com/connect/oauth2/authorize?appid=wx1&redirect_uri=https%3A%2F%2Fa.test%2Fcb%3Fx%3D1&response_type=code&scope=snsapi_userinfo&state=state#wechat_redirect'
    );
    expect(client.getAuthorizeURL('https://a.test/cb', '', '')).toBe(
      'https://open.weixin.qq.com/connect/oauth2/authorize?appid=wx1&redirect_uri=https%3A%2F%2Fa.test%2Fcb&response_type=code&scope=snsapi_base&state=#wechat_redirect'
    );
  });

  describe('sns user info', () => {
    let oauthClient: WechatOpenApiClient;
    let store: WechatOAuthTokenStore & { get: Mock; set: Mock };

    const token = {
      access_token: 'oa',
      expires_in: 7200,
      refresh_token: 'or',
      openid: 'o1',
      scope: 'snsapi_userinfo',
      unionid: 'u1',
      create_at: 1
    };

    beforeEach(() => {
      store = oauthStore();
      oauthClient = new WechatOpenApiClient('wx1', 'secret', { http, oauthTokenStore: store });
    });

    it('stores the oauth token by openid and uses it for the user info', async () => {
      http
        .mockResolvedValueOnce(jsonResponse({ ...token, create_at: undefined }))
        .mockResolvedValueOnce(jsonResponse({ openid: 'o1', nickname: 'nick' }));

      const saved = await oauthClient.getOAuthAccessToken('code');
      await expect(oauthClient.getSnsUserInfo('o1')).resolves.toEqual({ openid: 'o1', nickname: 'nick' });

      expect(urls(http)).toEqual([
        `${API}/sns/oauth2/access_token?appid=wx1&secret=secret&code=code&grant_type=authorization_code`,
        `${API}/sns/userinfo?access_token=oa&openid=o1&lang=en`
      ]);
      expect(saved.data.create_at).toBe(saved.createAt);
      expect(store.set).toHaveBeenCalledWith('o1', saved.data);
    });

    it('refreshes an expired oauth token before loading the user info', async () => {
      await store.set('o1', { ...token, create_at: Date.now() - 8000 * 1000 });
      http
        .mockResolvedValueOnce(jsonResponse({ ...token, access_token: 'oa2', refresh_token: 'or2' }))
        .mockResolvedValueOnce(jsonResponse({ openid: 'o1' }));

      await oauthClient.getSnsUserInfo('o1', { lang: 'zh_CN' });

      expect(urls(http)).toEqual([
        `${API}/sns/oauth2/refresh_token?appid=wx1&grant_type=refresh_token&refresh_token=or`,
        `${API}/sns/userinfo?access_token=oa2&openid=o1&lang=zh_CN`
      ]);
    });

    it('refuses to load a user that never authorized', async () => {
      await expect(oauthClient.getSnsUserInfo('stranger')).rejects.toThrow('No token for stranger, please authorize first.');
      expect(http).not.toHaveBeenCalled();
    });
  });

  it('caches tokens in memory when no store is given', async () => {
    const memoryClient = new WechatOpenApiClient('wx1', 'secret', { http });
    http
      .mockResolvedValueOnce(jsonResponse({ access_token: 'first', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 40001, errmsg: 'expired' }))
      .mockResolvedValueOnce(jsonResponse({ access_token: 'second', expires_in: 7200 }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 0, openid: 'o1' }))
      .mockResolvedValueOnce(jsonResponse({ errcode: 0, openid: 'o1' }));

    await memoryClient.getUser('o1');
    await memoryClient.getUser('o1');

    expect(urls(http)).toEqual([
      TOKEN_URL,
      `${API}/cgi-bin/user/info?openid=o1&lang=en&access_token=first`,
      TOKEN_URL,
      `${API}/cgi-bin/user/info?openid=o1&lang=en&access_token=second`,
      `${API}/cgi-bin/user/info?openid=o1&lang=en&access_token=second`
    ]);
  });
});
