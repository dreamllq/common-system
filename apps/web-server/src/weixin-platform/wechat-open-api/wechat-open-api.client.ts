import axios from 'axios';
import { createHash, randomBytes } from 'crypto';
import { WechatOpenApiError } from './wechat-open-api.error';

export interface WechatAccessToken {
  accessToken: string;
  expireTime: number;
}

export interface WechatJsTicket {
  ticket: string;
  expireTime: number;
}

export interface WechatStore<T> {
  get(): Promise<T | undefined | null>;
  set(value: T | null): Promise<void>;
}

export interface WechatOAuthToken {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  openid: string;
  scope: string;
  unionid?: string;
  create_at: number;
}

export interface WechatOAuthTokenStore {
  get(openid: string): Promise<WechatOAuthToken | undefined | null>;
  set(openid: string, token: WechatOAuthToken | null): Promise<void>;
}

export type WechatResponse<T> = T | { contentType: string; buffer: Buffer };

export interface WechatHttpResponse {
  status: number;
  contentType: string;
  data: Buffer;
}

export type WechatHttp = (method: 'GET' | 'POST', url: string, body?: string) => Promise<WechatHttpResponse>;

export interface WechatOpenApiClientOptions {
  tokenStore?: WechatStore<WechatAccessToken>;
  ticketStore?: WechatStore<WechatJsTicket>;
  oauthTokenStore?: WechatOAuthTokenStore;
  http?: WechatHttp;
}

interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
}

const TOKEN_ERROR_CODES = [40001, 40014, 41001, 42001];
const TOKEN_TTL_MARGIN_SECONDS = 10;

class WechatMemoryStore<T> implements WechatStore<T> {
  private value: T | null = null;

  async get(): Promise<T | undefined | null> {
    return this.value;
  }

  async set(value: T | null): Promise<void> {
    this.value = value;
  }
}

class WechatOAuthMemoryStore implements WechatOAuthTokenStore {
  private readonly tokens = new Map<string, WechatOAuthToken>();

  get(openid: string) {
    return Promise.resolve(this.tokens.get(openid));
  }

  async set(openid: string, token: WechatOAuthToken | null): Promise<void> {
    if (token === null) {
      this.tokens.delete(openid);
    } else {
      this.tokens.set(openid, token);
    }
  }
}

const axiosHttp: WechatHttp = async (method, url, body) => {
  const response = await axios.request({
    method,
    url,
    data: body,
    responseType: 'arraybuffer',
    timeout: 15000,
    validateStatus: () => true,
    headers:
      body === undefined
        ? { Accept: 'application/json' }
        : { 'Content-Type': 'application/json', Accept: 'application/json' }
  });
  return {
    status: response.status,
    contentType: String(response.headers['content-type'] ?? ''),
    data: Buffer.from(response.data)
  };
};

export function sign(params: Record<string, string>): string {
  const text = Object.keys(params)
    .sort()
    .map(key => `${key.toLowerCase()}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(text).digest('hex');
}

export class WechatOpenApiClient {
  private readonly apiRoot = 'https://api.weixin.qq.com';
  private readonly prefix = `${this.apiRoot}/cgi-bin/`;
  private readonly snsPrefix = `${this.apiRoot}/sns/`;
  private readonly tokenStore: WechatStore<WechatAccessToken>;
  private readonly ticketStore: WechatStore<WechatJsTicket>;
  private readonly oauthTokenStore: WechatOAuthTokenStore;
  private readonly http: WechatHttp;

  constructor(
    readonly appid: string,
    private readonly appSecret: string,
    options: WechatOpenApiClientOptions = {}
  ) {
    this.tokenStore = options.tokenStore ?? new WechatMemoryStore<WechatAccessToken>();
    this.ticketStore = options.ticketStore ?? new WechatMemoryStore<WechatJsTicket>();
    this.oauthTokenStore = options.oauthTokenStore ?? new WechatOAuthMemoryStore();
    this.http = options.http ?? axiosHttp;
  }

  async ensureAccessToken(): Promise<WechatAccessToken> {
    const cached = await this.tokenStore.get();
    if (cached && cached.accessToken && Date.now() < cached.expireTime) {
      return cached;
    }
    return this.getAccessToken();
  }

  async getAccessToken(): Promise<WechatAccessToken> {
    const data = await this.sendJson<{ access_token?: string; expires_in: number }>('GET', `${this.prefix}token`, {
      query: { grant_type: 'client_credential', appid: this.appid, secret: this.appSecret }
    });
    if (!data.access_token) {
      throw new Error('wechat api returned no access token');
    }
    const token = {
      accessToken: data.access_token,
      expireTime: Date.now() + (data.expires_in - TOKEN_TTL_MARGIN_SECONDS) * 1000
    };
    await this.tokenStore.set(token);
    return token;
  }

  async get<T = any>(path: string, query: RequestOptions['query'] = {}): Promise<WechatResponse<T>> {
    return this.request<T>('GET', path, { query });
  }

  async post<T = any>(path: string, body?: unknown, query: RequestOptions['query'] = {}): Promise<WechatResponse<T>> {
    return this.request<T>('POST', path, { body, query });
  }

  async code2Session(jsCode: string): Promise<{ openid: string; unionid?: string; session_key?: string }> {
    return this.sendJson('GET', `${this.snsPrefix}jscode2session`, {
      query: { appid: this.appid, secret: this.appSecret, js_code: jsCode, grant_type: 'authorization_code' }
    });
  }

  async getUser(openid: string, lang = 'en') {
    return this.get('user/info', { openid, lang });
  }

  async getJsConfig({ debug, url, jsApiList }: { debug?: boolean; url: string; jsApiList: string[] }) {
    const { ticket } = await this.ensureJsTicket();
    const nonceStr = randomBytes(16).toString('hex');
    const timestamp = String(Math.floor(Date.now() / 1000));
    return {
      debug,
      appId: this.appid,
      timestamp,
      nonceStr,
      signature: sign({ jsapi_ticket: ticket, noncestr: nonceStr, timestamp, url }),
      jsApiList
    };
  }

  async getAllPrivateTemplate() {
    return this.get('template/get_all_private_template');
  }

  delPrivateTemplate(templateId: string) {
    return this.post('template/del_private_template', { template_id: templateId });
  }

  sendTemplate(openid: string, templateId: string, url: string, topColor?: string, data?: unknown, miniprogram?: unknown) {
    return this.post('message/template/send', {
      touser: openid,
      template_id: templateId,
      url,
      miniprogram,
      color: topColor,
      data
    });
  }

  getAuthorizeURL(redirect: string, state: string, scope: string): string {
    const query = new URLSearchParams({
      appid: this.appid,
      redirect_uri: redirect,
      response_type: 'code',
      scope: scope || 'snsapi_base',
      state: state || ''
    });
    return `https://open.weixin.qq.com/connect/oauth2/authorize?${query}#wechat_redirect`;
  }

  async getOAuthAccessToken(code: string): Promise<{ data: WechatOAuthToken; createAt: number }> {
    const data = await this.sendJson<WechatOAuthToken>('GET', `${this.snsPrefix}oauth2/access_token`, {
      query: { appid: this.appid, secret: this.appSecret, code, grant_type: 'authorization_code' }
    });
    return this.processOAuthToken(data);
  }

  async getSnsUserInfo(openid: string, options: { openid?: string; lang?: string } = {}) {
    let token = await this.oauthTokenStore.get(openid);
    if (!token) {
      throw new Error(`No token for ${openid}, please authorize first.`);
    }
    let accessToken: string;
    if (token.access_token && Date.now() < token.create_at + token.expires_in * 1000) {
      accessToken = token.access_token;
    } else {
      const refreshed = await this.refreshOAuthAccessToken(token.refresh_token);
      token = refreshed.data;
      accessToken = token.access_token;
    }
    return this.send('GET', `${this.snsPrefix}userinfo`, {
      query: { access_token: accessToken, openid, lang: options.lang || 'en' }
    });
  }

  private async refreshOAuthAccessToken(refreshToken: string): Promise<{ data: WechatOAuthToken; createAt: number }> {
    const data = await this.sendJson<WechatOAuthToken>('GET', `${this.snsPrefix}oauth2/refresh_token`, {
      query: { appid: this.appid, grant_type: 'refresh_token', refresh_token: refreshToken }
    });
    return this.processOAuthToken(data);
  }

  private async processOAuthToken(data: WechatOAuthToken): Promise<{ data: WechatOAuthToken; createAt: number }> {
    data.create_at = Date.now();
    await this.oauthTokenStore.set(data.openid, data);
    return { data, createAt: data.create_at };
  }

  private async ensureJsTicket(): Promise<WechatJsTicket> {
    const cached = await this.ticketStore.get();
    if (cached && cached.ticket && Date.now() < cached.expireTime) {
      return cached;
    }
    const data = await this.getJson<{ ticket: string; expires_in: number }>('ticket/getticket', { type: 'jsapi' });
    const ticket = {
      ticket: data.ticket,
      expireTime: Date.now() + (data.expires_in - TOKEN_TTL_MARGIN_SECONDS) * 1000
    };
    await this.ticketStore.set(ticket);
    return ticket;
  }

  private async getJson<T>(path: string, query: RequestOptions['query']): Promise<T> {
    return (await this.request<T>('GET', path, { query })) as T;
  }

  private resolveUrl(path: string): string {
    if (path.startsWith('http')) {
      return path;
    }
    return path.startsWith('/') ? `${this.apiRoot}${path}` : this.prefix + path;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, options: RequestOptions, retry = 3): Promise<WechatResponse<T>> {
    const { accessToken } = await this.ensureAccessToken();
    try {
      return await this.send<T>(method, this.resolveUrl(path), {
        ...options,
        query: { ...options.query, access_token: accessToken }
      });
    } catch (error) {
      if (error instanceof WechatOpenApiError && TOKEN_ERROR_CODES.includes(error.errcode) && retry > 0) {
        await this.tokenStore.set(null);
        await this.getAccessToken();
        return this.request<T>(method, path, options, retry - 1);
      }
      throw error;
    }
  }

  private async send<T>(method: 'GET' | 'POST', url: string, options: RequestOptions): Promise<WechatResponse<T>> {
    const response = await this.fetch(method, url, options);
    if (!/json|text\/plain/i.test(response.contentType)) {
      return { contentType: response.contentType, buffer: response.data };
    }
    return this.parse<T>(response);
  }

  private async sendJson<T>(method: 'GET' | 'POST', url: string, options: RequestOptions): Promise<T> {
    return this.parse<T>(await this.fetch(method, url, options));
  }

  private async fetch(method: 'GET' | 'POST', url: string, options: RequestOptions): Promise<WechatHttpResponse> {
    const target = new URL(url);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) {
        target.searchParams.set(key, String(value));
      }
    }
    const response = await this.http(
      method,
      target.toString(),
      options.body === undefined ? undefined : JSON.stringify(options.body)
    );
    if (response.status < 200 || response.status > 204) {
      throw new Error(`wechat api responded with status ${response.status}`);
    }
    return response;
  }

  private parse<T>(response: WechatHttpResponse): T {
    const text = response.data.toString('utf8');
    let data: T;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`wechat api returned unparsable json: ${text.slice(0, 200)}`);
    }
    if (data && (data as any).errcode) {
      throw new WechatOpenApiError((data as any).errcode, (data as any).errmsg);
    }
    return data;
  }
}
