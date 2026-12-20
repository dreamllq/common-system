export const IDENTITY_PROVIDERS = [
  'wechat',
  'qq',
  'dingtalk',
  'feishu',
] as const;

export const IDENTITY_PROVIDER_REGISTRY = Symbol('IDENTITY_PROVIDER_REGISTRY');

export type IdentityProviderKind = (typeof IDENTITY_PROVIDERS)[number];

export interface IdentityProfile {
  openId: string;
  unionId: string | null;
  nickname: string | null;
  avatar: string | null;
}

export interface ProviderEndpoints {
  authorize: string;
  token: string;
  user: string;
  openid?: string;
}

export interface ProviderSettings {
  clientId: string;
  clientSecret: string;
  scopes: string;
  endpoints: Partial<ProviderEndpoints> | null;
}

export interface AuthorizationRequest {
  redirectUri: string;
  state: string;
}

export interface ExchangeRequest {
  code: string;
  redirectUri: string;
}

export interface IdentityProvider {
  readonly kind: IdentityProviderKind;
  readonly label: string;
  readonly defaultEndpoints: ProviderEndpoints;
  authorizationUrl(
    settings: ProviderSettings,
    request: AuthorizationRequest,
  ): string;
  exchange(
    settings: ProviderSettings,
    request: ExchangeRequest,
  ): Promise<IdentityProfile>;
}
