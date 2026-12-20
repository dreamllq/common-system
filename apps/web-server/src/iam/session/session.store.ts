import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from 'src/redis/redis.module';
import type { AuthMode } from './iam-session.entity';

export interface StoredSession {
  sid: string;
  userId: string;
  mode: AuthMode;
  idleSeconds: number;
  refreshTokenHash: string;
  previousRefreshTokenHash: string | null;
  previousValidUntil: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  revoked?: boolean;
  revokeReason?: string | null;
  mustChangePassword?: boolean;
  authenticatedAt?: number;
  system?: string;
}

const SESSION_TTL_SLACK_SECONDS = 60;
const REVOKED_RETENTION_SECONDS = 15 * 60;
const USER_INDEX_TTL_SECONDS = 31 * 24 * 60 * 60;

@Injectable()
export class SessionStore {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private sessionKey(sid: string): string {
    return `iam:session:${sid}`;
  }

  private userKey(userId: string): string {
    return `iam:user-sessions:${userId}`;
  }

  private lockKey(sid: string): string {
    return `iam:session-lock:${sid}`;
  }

  async get(sid: string): Promise<StoredSession | null> {
    const raw = await this.redis.get(this.sessionKey(sid));
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  }

  async save(session: StoredSession): Promise<void> {
    const ttl = Math.max(1, Math.ceil((session.idleExpiresAt - Date.now()) / 1000) + SESSION_TTL_SLACK_SECONDS);
    await this.redis.set(this.sessionKey(session.sid), JSON.stringify(session), 'EX', ttl);
    await this.redis.sadd(this.userKey(session.userId), session.sid);
    await this.redis.expire(this.userKey(session.userId), USER_INDEX_TTL_SECONDS);
  }

  async delete(sid: string, userId: string): Promise<void> {
    await this.redis.del(this.sessionKey(sid));
    await this.redis.srem(this.userKey(userId), sid);
  }

  async markRevoked(sid: string, userId: string, reason: string): Promise<boolean> {
    const session = await this.get(sid);
    if (!session) {
      await this.delete(sid, userId);
      return false;
    }
    if (session.revoked) {
      return false;
    }
    await this.redis.set(
      this.sessionKey(sid),
      JSON.stringify({ ...session, revoked: true, revokeReason: reason } satisfies StoredSession),
      'EX',
      REVOKED_RETENTION_SECONDS
    );
    await this.redis.srem(this.userKey(userId), sid);
    return true;
  }

  list(userId: string): Promise<string[]> {
    return this.redis.smembers(this.userKey(userId));
  }

  async acquireLock(sid: string): Promise<boolean> {
    return (await this.redis.set(this.lockKey(sid), '1', 'PX', 5000, 'NX')) === 'OK';
  }

  async releaseLock(sid: string): Promise<void> {
    await this.redis.del(this.lockKey(sid));
  }
}
