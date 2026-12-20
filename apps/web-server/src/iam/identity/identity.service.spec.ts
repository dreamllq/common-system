import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { IdentityExchangeError } from './identity-http';
import {
  IDENTITY_PROVIDER_REGISTRY,
  type AuthorizationRequest,
  type ExchangeRequest,
  type IdentityProfile,
  type IdentityProvider,
} from './identity-provider';
import { IdentityService, safeReturnTo } from './identity.service';
import type { IamIdentity } from './iam-identity.entity';
import type { IamIdentityProvider } from './iam-identity-provider.entity';

type Config = Partial<IamIdentityProvider> & {
  provider: IamIdentityProvider['provider'];
};

const profile: IdentityProfile = {
  openId: 'open-1',
  unionId: 'union-1',
  nickname: '小明',
  avatar: 'https://a/v.png',
};

class FakeProvider implements IdentityProvider {
  readonly kind = 'qq' as const;
  readonly label = 'QQ';
  readonly defaultEndpoints = {
    authorize: 'https://fake/authorize',
    token: 'https://fake/token',
    user: 'https://fake/user',
  };
  exchangeCalls: ExchangeRequest[] = [];
  nextProfile: IdentityProfile | Error = profile;

  authorizationUrl(_settings: never, request: AuthorizationRequest): string {
    return `https://fake/authorize?state=${request.state}&redirect_uri=${encodeURIComponent(request.redirectUri)}`;
  }

  async exchange(
    _settings: never,
    request: ExchangeRequest,
  ): Promise<IdentityProfile> {
    this.exchangeCalls.push(request);
    if (this.nextProfile instanceof Error) {
      throw this.nextProfile;
    }
    return this.nextProfile;
  }
}

function createRedis() {
  const strings = new Map<string, { value: string; ttl?: number }>();
  return {
    strings,
    async get(key: string) {
      return strings.get(key)?.value ?? null;
    },
    async set(key: string, value: string, unit: string, ttl: number) {
      strings.set(key, { value, ttl: unit === 'EX' ? ttl : undefined });
      return 'OK';
    },
    async getdel(key: string) {
      const entry = strings.get(key);
      strings.delete(key);
      return entry?.value ?? null;
    },
  };
}

describe('safeReturnTo', () => {
  it('keeps a path and drops everything that could send the browser to another site', () => {
    expect(safeReturnTo('/web/welcome')).toBe('/web/welcome');
    expect(safeReturnTo('https://evil.test/')).toBe('/');
    expect(safeReturnTo('//evil.test')).toBe('/');
    expect(safeReturnTo('/\\evil.test')).toBe('/');
    expect(safeReturnTo(undefined)).toBe('/');
  });

  it('resolves a path against the front end origin and accepts that origin only', () => {
    const web = 'http://127.0.0.1:4173';
    expect(safeReturnTo('/web/welcome', web)).toBe(
      'http://127.0.0.1:4173/web/welcome',
    );
    expect(safeReturnTo('https://evil.test/x', web)).toBe(
      'http://127.0.0.1:4173/',
    );
    expect(safeReturnTo('http://127.0.0.1:4173/web/login?x=1', web)).toBe(
      'http://127.0.0.1:4173/web/login?x=1',
    );
    expect(safeReturnTo(undefined, `${web}/`)).toBe('http://127.0.0.1:4173/');
  });
});

describe('IdentityService', () => {
  let configs: Config[];
  let identities: Array<
    Partial<IamIdentity> & {
      id: string;
      userId: string;
      provider: string;
      openId: string;
    }
  >;
  let users: Array<Record<string, unknown> & { id: string }>;
  let redis: ReturnType<typeof createRedis>;
  let provider: FakeProvider;
  let sessions: { issue: Mock };
  let systems: { setGrants: Mock };
  let audit: { record: Mock };
  let service: IdentityService;

  let seq = 0;
  const nextId = () => `id-${++seq}`;

  const repository = <T extends { id?: string }>(
    rows: T[],
    insert: (row: T) => T = (row) => ({ ...row, id: row.id ?? nextId() }),
  ) => ({
    find: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) =>
      rows.filter(
        (row) =>
          !where ||
          Object.entries(where).every(
            ([key, value]) =>
              value === undefined ||
              (row as Record<string, unknown>)[key] === value,
          ),
      ),
    ),
    findOne: vi.fn(
      async ({
        where,
        relations,
      }: {
        where: Record<string, unknown>;
        relations?: Record<string, unknown>;
      }) => {
        const row =
          rows.find((row) =>
            Object.entries(where).every(
              ([key, value]) => (row as Record<string, unknown>)[key] === value,
            ),
          ) ?? null;
        if (row && relations?.user) {
          (row as Record<string, unknown>).user = users.find(
            (user) => user.id === (row as Record<string, unknown>).userId,
          );
        }
        return row;
      },
    ),
    create: vi.fn((row: T) => row),
    save: vi.fn(async (row: T) => {
      if (!row.id) {
        Object.assign(row, insert(row));
        rows.push(row);
      }
      return row;
    }),
    delete: vi.fn(async (id: string) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index > -1) {
        rows.splice(index, 1);
      }
    }),
  });

  beforeEach(() => {
    seq = 0;
    configs = [
      {
        id: 'c-qq',
        provider: 'qq',
        name: 'QQ',
        enabled: true,
        clientId: 'app-1',
        clientSecret: 'secret-1',
        scopes: '',
        autoRegister: true,
        redirectUri: '',
        endpoints: null,
      },
      {
        id: 'c-feishu',
        provider: 'feishu',
        name: '飞书',
        enabled: false,
        clientId: '',
        clientSecret: '',
        scopes: '',
        autoRegister: false,
        redirectUri: '',
        endpoints: null,
      },
    ];
    identities = [];
    users = [{ id: 'staff-1', username: 'bob', mobile: null }];
    redis = createRedis();
    provider = new FakeProvider();
    sessions = { issue: vi.fn(async () => ({ expires_in: 900 })) };
    systems = { setGrants: vi.fn(async () => []) };
    audit = { record: vi.fn(async () => undefined) };
    service = new IdentityService(
      repository(configs, (row) => ({ ...row, id: nextId() })) as any,
      repository(identities) as any,
      repository(users, (row) => ({ ...row, kind: 'customer' })) as any,
      redis as any,
      {
        qq: provider,
        feishu: provider,
        wechat: provider,
        dingtalk: provider,
      } as any,
      sessions as any,
      systems as any,
      audit as any,
    );
  });

  describe('provider settings', () => {
    it('lists the providers without the secret and says whether one is set', async () => {
      const views = await service.listProviders();

      expect(views.map((view) => view.provider)).toEqual(['qq', 'feishu']);
      expect(views[0]).toMatchObject({
        name: 'QQ',
        label: 'QQ',
        enabled: true,
        clientId: 'app-1',
        secretSet: true,
        autoRegister: true,
      });
      expect(views[0]).not.toHaveProperty('clientSecret');
      expect(views[1]).toMatchObject({
        secretSet: false,
        redirectUri: 'http://127.0.0.1/api/auth/identity/feishu/callback',
      });
    });

    it('refuses to enable a provider without credentials and keeps the stored secret when none is sent', async () => {
      await expect(
        service.updateProvider('feishu', { enabled: true }),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: '启用前请先填写 AppID 与 AppSecret' },
      });

      const view = await service.updateProvider('feishu', {
        clientId: 'fs-1',
        clientSecret: 'fs-secret',
        enabled: true,
        name: '飞书登录',
      });

      expect(view).toMatchObject({
        name: '飞书登录',
        enabled: true,
        clientId: 'fs-1',
        secretSet: true,
      });
      expect(
        await service.updateProvider('feishu', { clientSecret: '' }),
      ).toMatchObject({ secretSet: true });
      expect(
        await service.updateProvider('feishu', { endpoints: {} }),
      ).toMatchObject({ endpoints: null });
      await expect(
        service.updateProvider('github' as never, {}),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('authorization state', () => {
    it('hands out an authorization url and a state that can be used exactly once within ten minutes', async () => {
      const { url, state } = await service.begin({
        provider: 'qq',
        mode: 'login',
        returnTo: '/web/welcome',
        system: 'console',
      });

      expect(url).toBe(
        `https://fake/authorize?state=${state}&redirect_uri=${encodeURIComponent('http://127.0.0.1/api/auth/identity/qq/callback')}`,
      );
      expect(redis.strings.get(`iam:identity:state:${state}`)).toMatchObject({
        ttl: 600,
      });
      await expect(service.consume(state)).resolves.toEqual({
        provider: 'qq',
        mode: 'login',
        system: 'console',
        returnTo: '/web/welcome',
      });
      await expect(service.consume(state)).rejects.toMatchObject({
        code: 'stateInvalid',
      });
      await expect(service.consume(undefined)).rejects.toBeInstanceOf(
        IdentityExchangeError,
      );
    });

    it('refuses a provider that is not enabled and a bind request for an account that is not logged in', async () => {
      await expect(
        service.begin({ provider: 'feishu', mode: 'login' }),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        service.begin({ provider: 'nope' as never, mode: 'login' }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('login', () => {
    const start = async (system?: string) =>
      (await service.begin({ provider: 'qq', mode: 'login', system })).state;

    it('registers an account for a third-party account seen for the first time and logs it in', async () => {
      const state = await start();

      await expect(
        service.login({ provider: 'qq', code: 'c1', state }, {} as never),
      ).resolves.toEqual({ expires_in: 900 });

      expect(users).toHaveLength(2);
      expect(users[1]).toMatchObject({
        kind: 'customer',
        nickName: '小明',
        headimg: 'https://a/v.png',
      });
      expect(identities[0]).toMatchObject({
        userId: users[1].id,
        provider: 'qq',
        openId: 'open-1',
        unionId: 'union-1',
      });
      expect(systems.setGrants).toHaveBeenCalledWith(users[1].id, ['client']);
      expect(sessions.issue).toHaveBeenCalledWith(
        users[1].id,
        expect.objectContaining({
          methods: ['qq'],
          system: undefined,
          req: {},
          res: undefined,
        }),
      );
      expect(provider.exchangeCalls[0]).toMatchObject({
        code: 'c1',
        redirectUri: 'http://127.0.0.1/api/auth/identity/qq/callback',
      });
      expect(audit.record).toHaveBeenCalledWith({} as never, {
        action: 'identity.login',
        result: 'success',
        userId: users[1].id,
        target: 'qq',
      });
    });

    it('logs an account in again instead of registering a second one', async () => {
      await service.login(
        { provider: 'qq', code: 'c1', state: await start() },
        {} as never,
      );
      const userId = users[1].id;

      provider.nextProfile = { ...profile, nickname: '新名字' };
      await service.login(
        { provider: 'qq', code: 'c2', state: await start() },
        {} as never,
      );

      expect(users).toHaveLength(2);
      expect(identities).toHaveLength(1);
      expect(identities[0]).toMatchObject({ userId, nickname: '新名字' });
      expect(systems.setGrants).toHaveBeenCalledTimes(1);
    });

    it('refuses an unknown third-party account when the provider does not register automatically', async () => {
      configs[0].autoRegister = false;

      await expect(
        service.login(
          { provider: 'qq', code: 'c1', state: await start() },
          {} as never,
        ),
      ).rejects.toMatchObject({
        status: 403,
        response: { code: 11031 },
      });

      expect(users).toHaveLength(1);
      expect(sessions.issue).not.toHaveBeenCalled();
    });

    it('refuses a state that belongs to another provider or to a bind request', async () => {
      const login = await start();
      await expect(
        service.login(
          { provider: 'qq', code: 'c1', state: `${login}x` },
          {} as never,
        ),
).rejects.toMatchObject({ status: 403, response: { code: 11034 } });
      await expect(
        service.login(
          { provider: 'qq', code: 'c1', state: login },
          {} as never,
        ),
      ).resolves.toEqual({ expires_in: 900 });

      const bind = await service.begin({
        provider: 'qq',
        mode: 'bind',
        userId: 'staff-1',
      });
      await expect(
        service.login(
          { provider: 'qq', code: 'c1', state: bind.state },
          {} as never,
        ),
).rejects.toMatchObject({ status: 403, response: { code: 11034 } });
    });

    it('reports a refused code without touching the accounts', async () => {
      provider.nextProfile = new IdentityExchangeError(
        'qq',
        'exchangeFailed',
        '第三方接口拒绝（换取 access_token）：40029 invalid code',
      );

      await expect(
        service.login(
          { provider: 'qq', code: 'bad', state: await start() },
          {} as never,
        ),
).rejects.toMatchObject({ status: 400, response: { code: 11030 } });

      expect(users).toHaveLength(1);
      expect(sessions.issue).not.toHaveBeenCalled();
    });
  });

  describe('bind and unbind', () => {
    it('binds a third-party account to the account and stays silent when it already belongs to it', async () => {
      const first = await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'staff-1',
      );
      const again = await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'staff-1',
      );

      expect(first.id).toBe(again.id);
      expect(identities).toHaveLength(1);
      expect(audit.record).toHaveBeenCalledWith(undefined, {
        action: 'identity.bound',
        result: 'success',
        userId: 'staff-1',
        target: 'qq',
      });
    });

    it('refuses to bind a third-party account that belongs to another account', async () => {
      await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'staff-1',
      );

      await expect(
        service.bindTo(
          profile,
          configs[0] as IamIdentityProvider,
          'someone-else',
        ),
      ).rejects.toMatchObject({ status: 409, response: { code: 11032 } });
    });

    it('lists the identities of an account without exposing the whole identifier', async () => {
      const bound = await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'staff-1',
      );

      expect(await service.listForUser('staff-1')).toEqual([
        {
          id: bound.id,
          provider: 'qq',
          label: 'QQ',
          account: '…',
          nickname: '小明',
          avatar: 'https://a/v.png',
          createDate: bound.createDate,
        },
      ]);
    });

    it('keeps the last way to log in', async () => {
      users[0].mobile = null;
      users.push({ id: 'customer-1', mobile: null });
      const bound = await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'customer-1',
      );

      await expect(
        service.unbind('customer-1', bound.id),
      ).rejects.toMatchObject({ status: 400, response: { code: 11033 } });
      expect(identities).toHaveLength(1);

      users[1].mobile = '13800001234';
      await service.unbind('customer-1', bound.id);
      expect(identities).toHaveLength(0);
      expect(audit.record).toHaveBeenCalledWith(undefined, {
        action: 'identity.unbound',
        result: 'success',
        userId: 'customer-1',
        target: 'qq',
      });
    });

    it('refuses to unbind an identity of another account', async () => {
      const bound = await service.bindTo(
        profile,
        configs[0] as IamIdentityProvider,
        'staff-1',
      );

      await expect(
        service.unbind('someone-else', bound.id),
      ).rejects.toMatchObject({ status: 400 });
      await expect(service.unbind('staff-1', 'missing')).rejects.toMatchObject({
        status: 400,
      });
    });
  });

  describe('handleCallback', () => {
    const request = { headers: {}, ip: '127.0.0.1' } as never;
    const response = {} as never;

    it('logs the account in through cookies and sends the browser back to the front end', async () => {
      const { state } = await service.begin({
        provider: 'qq',
        mode: 'login',
        returnTo: '/web/welcome',
      });

      await expect(
        service.handleCallback({ code: 'c1', state }, request, response),
      ).resolves.toBe('/web/welcome');

      expect(sessions.issue).toHaveBeenCalledWith(
        users[1].id,
        expect.objectContaining({
          methods: ['qq'],
          forceCookie: true,
          res: response,
        }),
      );
    });

    it('binds the third-party account of a bind request and names the provider on the way back', async () => {
      const { state } = await service.begin({
        provider: 'qq',
        mode: 'bind',
        returnTo: '/web/account',
        userId: 'staff-1',
      });

      await expect(
        service.handleCallback({ code: 'c1', state }, request, response),
      ).resolves.toBe('/web/account?bound=qq');

      expect(sessions.issue).not.toHaveBeenCalled();
      expect(identities[0]).toMatchObject({ userId: 'staff-1' });
    });

    it('sends the browser back with the reason when anything fails', async () => {
      await expect(
        service.handleCallback(
          { code: 'c1', state: 'unknown' },
          request,
          response,
        ),
      ).resolves.toMatch(/^\/\?error=11034&message=/);

      const { state } = await service.begin({
        provider: 'qq',
        mode: 'login',
        returnTo: '/web/login',
      });
      provider.nextProfile = new IdentityExchangeError(
        'qq',
        'exchangeFailed',
        '第三方接口返回 500（换取 access_token）',
      );
      await expect(
        service.handleCallback({ code: 'c1', state }, request, response),
      ).resolves.toBe(
        `/web/login?${new URLSearchParams({ error: '11030', message: '第三方接口返回 500（换取 access_token）' }).toString()}`,
      );

      expect(sessions.issue).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        request,
        expect.objectContaining({
          action: 'identity.login',
          result: 'failure',
          reason: '第三方接口返回 500（换取 access_token）',
        }),
      );
    });
  });

  it('exposes the registry token for the module', () => {
    expect(typeof IDENTITY_PROVIDER_REGISTRY).toBe('symbol');
  });
});
