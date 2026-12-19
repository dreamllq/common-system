import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Request, Response } from 'express';
import { XMLParser } from 'fast-xml-parser';

export interface WechatMessage {
  [key: string]: string | WechatMessage | WechatMessage[];
}

export interface WechatMessageConfig {
  token: string;
  appid: string;
  encodingAESKey: string;
  checkSignature: boolean;
}

export interface WechatMessageContext {
  message: WechatMessage;
  crypt: WechatMessageCrypt | null;
  encrypted: boolean;
}

export type WechatReplyResponse = Response & { reply?: (content?: string) => void };

export class WechatMessageError extends Error {}

interface WechatCallbackQuery {
  signature?: string;
  msg_signature?: string;
  timestamp?: string;
  nonce?: string;
  echostr?: string;
  encrypt_type?: string;
}

function sha1(text: string): string {
  return createHash('sha1').update(text).digest('hex');
}

export function checkSignature(token: string, query: { signature?: string; timestamp?: string; nonce?: string }): boolean {
  const expected = sha1([token, query.timestamp, query.nonce].sort().join(''));
  return expected === query.signature;
}

export class WechatMessageCrypt {
  private readonly key: Buffer;
  private readonly iv: Buffer;

  constructor(
    private readonly token: string,
    encodingAESKey: string,
    private readonly appid: string
  ) {
    this.key = Buffer.from(`${encodingAESKey}=`, 'base64');
    if (this.key.length !== 32) {
      throw new WechatMessageError('invalid encodingAESKey');
    }
    this.iv = this.key.subarray(0, 16);
  }

  getSignature(timestamp: string, nonce: string, encrypt: string): string {
    return sha1([this.token, timestamp, nonce, encrypt].sort().join(''));
  }

  encrypt(xml: string): string {
    const msg = Buffer.from(xml, 'utf8');
    const msgLength = Buffer.alloc(4);
    msgLength.writeUInt32BE(msg.length, 0);
    const message = Buffer.concat([randomBytes(16), msgLength, msg, Buffer.from(this.appid, 'utf8')]);
    const padding = 32 - (message.length % 32);
    const plain = Buffer.concat([message, Buffer.alloc(padding, padding)]);
    const cipher = createCipheriv('aes-256-cbc', this.key, this.iv);
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(plain), cipher.final()]).toString('base64');
  }

  decrypt(encrypt: string): { message: string; appid: string } {
    const decipher = createDecipheriv('aes-256-cbc', this.key, this.iv);
    decipher.setAutoPadding(false);
    const padded = Buffer.concat([decipher.update(encrypt, 'base64'), decipher.final()]);
    const padding = padded[padded.length - 1];
    const plain = padding >= 1 && padding <= 32 ? padded.subarray(0, padded.length - padding) : padded;
    const content = plain.subarray(16);
    const length = content.readUInt32BE(0);
    const appid = content.subarray(4 + length).toString('utf8');
    if (appid !== this.appid) {
      throw new WechatMessageError('invalid appid');
    }
    return { message: content.subarray(4, 4 + length).toString('utf8'), appid };
  }
}

const parser = new XMLParser({ parseTagValue: false, parseAttributeValue: false, trimValues: true });

function flatten(value: any): any {
  if (Array.isArray(value)) {
    return value.map(flatten);
  }
  if (value && typeof value === 'object') {
    const result: any = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = flatten(item);
    }
    return result;
  }
  return typeof value === 'string' ? value.trim() : value;
}

export function parseMessage(xml: string): WechatMessage {
  const parsed = parser.parse(xml);
  if (!parsed || typeof parsed !== 'object' || !('xml' in parsed) || !parsed.xml || typeof parsed.xml !== 'object') {
    throw new WechatMessageError('bad message');
  }
  return flatten(parsed.xml);
}

async function readBody(req: Request): Promise<string> {
  if (typeof req.body === 'string' && req.body.length > 0) {
    return req.body;
  }
  if (Buffer.isBuffer(req.body) && req.body.length > 0) {
    return req.body.toString('utf8');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readWechatMessage(
  config: WechatMessageConfig,
  req: Request,
  res: Response
): Promise<WechatMessageContext | null> {
  const query = req.query as WechatCallbackQuery;
  if (query.encrypt_type && query.msg_signature) {
    const crypt = new WechatMessageCrypt(config.token, config.encodingAESKey, config.appid);
    if (req.method === 'GET') {
      if (query.msg_signature !== crypt.getSignature(query.timestamp, query.nonce, query.echostr)) {
        res.writeHead(401);
        res.end('Invalid signature');
        return null;
      }
      res.writeHead(200);
      res.end(crypt.decrypt(query.echostr).message);
      return null;
    }
    const body = await readBody(req);
    if (!body) {
      throw new WechatMessageError('body is empty');
    }
    const encrypt = parseMessage(body).Encrypt;
    if (typeof encrypt !== 'string') {
      throw new WechatMessageError('bad encrypted message');
    }
    if (query.msg_signature !== crypt.getSignature(query.timestamp, query.nonce, encrypt)) {
      res.writeHead(401);
      res.end('Invalid signature');
      return null;
    }
    return { message: parseMessage(crypt.decrypt(encrypt).message), crypt, encrypted: true };
  }

  if (config.checkSignature && !checkSignature(config.token, query)) {
    res.writeHead(401);
    res.end('Invalid signature');
    return null;
  }
  if (req.method === 'GET') {
    res.writeHead(200);
    res.end(query.echostr);
    return null;
  }
  const body = await readBody(req);
  if (!body) {
    throw new WechatMessageError('body is empty');
  }
  return { message: parseMessage(body), crypt: null, encrypted: false };
}

function cdata(text: string): string {
  return `<![CDATA[${String(text).replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`;
}

export function buildTextReply(toUserName: string, fromUserName: string, content: string): string {
  return (
    `<xml>` +
    `<ToUserName>${cdata(toUserName)}</ToUserName>` +
    `<FromUserName>${cdata(fromUserName)}</FromUserName>` +
    `<CreateTime>${Math.floor(Date.now() / 1000)}</CreateTime>` +
    `<MsgType>${cdata('text')}</MsgType>` +
    `<Content>${cdata(content)}</Content>` +
    `</xml>`
  );
}

export function buildEncryptedEnvelope(crypt: WechatMessageCrypt, xml: string): string {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = String(randomBytes(5).readUIntBE(0, 5));
  const encrypt = crypt.encrypt(xml);
  return (
    `<xml>` +
    `<Encrypt>${cdata(encrypt)}</Encrypt>` +
    `<MsgSignature>${cdata(crypt.getSignature(timestamp, nonce, encrypt))}</MsgSignature>` +
    `<TimeStamp>${timestamp}</TimeStamp>` +
    `<Nonce>${cdata(nonce)}</Nonce>` +
    `</xml>`
  );
}

export function attachReply(res: WechatReplyResponse, context: WechatMessageContext): void {
  const { message } = context;
  res.reply = (content?: string) => {
    res.writeHead(200);
    if (!content) {
      res.end('');
      return;
    }
    const xml = buildTextReply(String(message.FromUserName), String(message.ToUserName), content);
    res.end(context.encrypted && context.crypt ? buildEncryptedEnvelope(context.crypt, xml) : xml);
  };
}
