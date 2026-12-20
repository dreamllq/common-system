import axios from 'axios';
import { HttpException, HttpStatus } from '@nestjs/common';
import { createDecipheriv, createPrivateKey, createPublicKey, randomBytes, sign, verify, type KeyObject } from 'crypto';

export interface WechatPayCredentials {
  mchid: string;
  serialNo: string;
  privateKey: string;
  apiV3Key: string;
  platformSerial: string;
  platformPublicKey: string;
}

export interface WechatPayHttpResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  data: Buffer;
}

export type WechatPayHttp = (
  method: 'GET' | 'POST',
  url: string,
  body: string | undefined,
  headers: Record<string, string>
) => Promise<WechatPayHttpResponse>;

export interface WechatPaySignatureParts {
  timestamp: string;
  nonce: string;
  body: string;
  signature: string;
  serial: string;
}

export interface JsapiPrepayInput {
  appid: string;
  description: string;
  outTradeNo: string;
  notifyUrl: string;
  total: number;
  openid: string;
  attach?: string;
}

export interface WechatPayRefundInput {
  outRefundNo: string;
  total: number;
  refund: number;
  outTradeNo?: string;
  transactionId?: string;
  notifyUrl?: string;
  reason?: string;
}

export interface WechatPayEncryptedResource {
  algorithm: string;
  ciphertext: string;
  nonce: string;
  associated_data?: string;
}

export interface WechatPayNotification<T> {
  id: string;
  createTime: string;
  eventType: string;
  resourceType: string;
  summary: string;
  resource: T;
}

export interface WechatPayClientOptions {
  http?: WechatPayHttp;
  now?: () => number;
  nonce?: () => string;
}

const API_ROOT = 'https://api.mch.weixin.qq.com';
const NOTIFICATION_MAX_AGE_MS = 5 * 60 * 1000;
const API_V3_KEY_LENGTH = 32;
const AUTH_SCHEME = 'WECHATPAY2-SHA256-RSA2048';

export class WechatPayError extends HttpException {
  constructor(
    readonly upstreamStatus: number,
    readonly code: string,
    message: string
  ) {
    super({ message, code }, upstreamStatus >= 500 ? HttpStatus.BAD_GATEWAY : HttpStatus.BAD_REQUEST);
  }
}

const header = (headers: Record<string, string | string[] | undefined>, name: string): string => {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
};

const axiosHttp: WechatPayHttp = async (method, url, body, headers) => {
  const response = await axios.request({
    method,
    url,
    data: body,
    headers,
    responseType: 'arraybuffer',
    timeout: 15000,
    validateStatus: () => true
  });
  return { status: response.status, headers: response.headers as Record<string, string | string[] | undefined>, data: Buffer.from(response.data) };
};

export class WechatPayClient {
  private readonly privateKey: KeyObject;
  private readonly platformKey: KeyObject;
  private readonly apiV3Key: Buffer;
  private readonly http: WechatPayHttp;
  private readonly now: () => number;
  private readonly nonce: () => string;

  constructor(
    readonly credentials: WechatPayCredentials,
    options: WechatPayClientOptions = {}
  ) {
    this.privateKey = createPrivateKey(credentials.privateKey);
    this.platformKey = createPublicKey(credentials.platformPublicKey);
    if (Buffer.byteLength(credentials.apiV3Key, 'utf8') !== API_V3_KEY_LENGTH) {
      throw new Error('the APIv3 key must be 32 characters long');
    }
    this.apiV3Key = Buffer.from(credentials.apiV3Key, 'utf8');
    this.http = options.http ?? axiosHttp;
    this.now = options.now ?? Date.now;
    this.nonce = options.nonce ?? (() => randomBytes(16).toString('hex'));
  }

  async prepayJsapi(input: JsapiPrepayInput): Promise<string> {
    const result = await this.request<{ prepay_id: string }>('POST', '/v3/pay/transactions/jsapi', {
      appid: input.appid,
      mchid: this.credentials.mchid,
      description: input.description,
      out_trade_no: input.outTradeNo,
      notify_url: input.notifyUrl,
      attach: input.attach,
      amount: { total: input.total, currency: 'CNY' },
      payer: { openid: input.openid }
    });
    return result.prepay_id;
  }

  createPayParams(appid: string, prepayId: string) {
    const timeStamp = String(Math.floor(this.now() / 1000));
    const nonceStr = this.nonce().slice(0, 32);
    const packageValue = `prepay_id=${prepayId}`;
    const paySign = this.signWithMerchantKey(`${appid}\n${timeStamp}\n${nonceStr}\n${packageValue}\n`);
    return { appId: appid, timeStamp, nonceStr, package: packageValue, signType: 'RSA', paySign };
  }

  queryOrder(outTradeNo: string) {
    return this.request('GET', `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(this.credentials.mchid)}`);
  }

  async closeOrder(outTradeNo: string): Promise<void> {
    await this.request<void>('POST', `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}/close`, { mchid: this.credentials.mchid });
  }

  refund(input: WechatPayRefundInput) {
    return this.request('POST', '/v3/refund/domestic/refunds', {
      out_trade_no: input.outTradeNo,
      transaction_id: input.transactionId,
      out_refund_no: input.outRefundNo,
      notify_url: input.notifyUrl,
      reason: input.reason,
      amount: { refund: input.refund, total: input.total, currency: 'CNY' }
    });
  }

  queryRefund(outRefundNo: string) {
    return this.request('GET', `/v3/refund/domestic/refunds/${encodeURIComponent(outRefundNo)}`);
  }

  verifySignature(parts: WechatPaySignatureParts): boolean {
    if (parts.serial !== this.credentials.platformSerial) {
      return false;
    }
    return this.verifyWithPlatformKey(`${parts.timestamp}\n${parts.nonce}\n${parts.body}\n`, parts.signature);
  }

  verifyNotification(headers: Record<string, string | string[] | undefined>, body: string): boolean {
    const timestamp = header(headers, 'Wechatpay-Timestamp');
    if (!/^\d+$/.test(timestamp) || Math.abs(this.now() - Number(timestamp) * 1000) > NOTIFICATION_MAX_AGE_MS) {
      return false;
    }
    return this.verifySignature({
      timestamp,
      nonce: header(headers, 'Wechatpay-Nonce'),
      body,
      signature: header(headers, 'Wechatpay-Signature'),
      serial: header(headers, 'Wechatpay-Serial')
    });
  }

  decryptNotification<T>(resource: WechatPayEncryptedResource): T {
    const ciphertext = Buffer.from(resource.ciphertext, 'base64');
    const data = ciphertext.subarray(0, ciphertext.length - 16);
    const authTag = ciphertext.subarray(ciphertext.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', this.apiV3Key, Buffer.from(resource.nonce, 'utf8'));
    decipher.setAuthTag(authTag);
    decipher.setAAD(Buffer.from(resource.associated_data ?? '', 'utf8'));
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')) as T;
  }

  readNotification<T>(body: string): WechatPayNotification<T> {
    const envelope = JSON.parse(body) as { id: string; create_time: string; event_type: string; resource_type: string; summary: string; resource: WechatPayEncryptedResource };
    return {
      id: envelope.id,
      createTime: envelope.create_time,
      eventType: envelope.event_type,
      resourceType: envelope.resource_type,
      summary: envelope.summary,
      resource: this.decryptNotification<T>(envelope.resource)
    };
  }

  signWithMerchantKey(message: string): string {
    return sign('RSA-SHA256', Buffer.from(message, 'utf8'), this.privateKey).toString('base64');
  }

  verifyWithPlatformKey(message: string, signature: string): boolean {
    try {
      return verify('RSA-SHA256', Buffer.from(message, 'utf8'), this.platformKey, Buffer.from(signature, 'base64'));
    } catch {
      return false;
    }
  }

  authorization(method: string, path: string, timestamp: string, nonce: string, body: string | undefined): string {
    const signature = this.signWithMerchantKey(`${method}\n${path}\n${timestamp}\n${nonce}\n${body ?? ''}\n`);
    return `${AUTH_SCHEME} mchid="${this.credentials.mchid}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${this.credentials.serialNo}"`;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const timestamp = String(Math.floor(this.now() / 1000));
    const nonce = this.nonce();
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const response = await this.http(method, `${API_ROOT}${path}`, payload, {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'custom-web-project',
      Authorization: this.authorization(method, path, timestamp, nonce, payload)
    });
    const raw = response.data.toString('utf8');
    const signature = header(response.headers, 'Wechatpay-Signature');
    if (!signature || !this.verifySignature({ timestamp: header(response.headers, 'Wechatpay-Timestamp'), nonce: header(response.headers, 'Wechatpay-Nonce'), body: raw, signature, serial: header(response.headers, 'Wechatpay-Serial') })) {
      throw new Error(`wechat pay response for ${path} is not signed by the platform`);
    }
    if (response.status >= 200 && response.status < 300) {
      return (raw ? JSON.parse(raw) : undefined) as T;
    }
    const error = raw ? (JSON.parse(raw) as { code?: string; message?: string }) : {};
    throw new WechatPayError(response.status, error.code ?? 'HTTP_ERROR', error.message ?? `wechat pay responded with status ${response.status}`);
  }
}
