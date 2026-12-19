import { Inject, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Injectable()
export class RedisClientHolder implements OnModuleDestroy {
  readonly client: Redis;

  constructor() {
    this.client = new Redis({
      host: process.env.LWS_REDIS_HOST,
      port: Number(process.env.LWS_REDIS_PORT),
      db: Number(process.env.LWS_REDIS_DB),
      maxRetriesPerRequest: null
    });
  }

  onModuleDestroy() {
    this.client.disconnect();
  }
}

@Module({
  providers: [
    RedisClientHolder,
    {
      provide: REDIS_CLIENT,
      useFactory: (holder: RedisClientHolder) => holder.client,
      inject: [RedisClientHolder]
    }
  ],
  exports: [REDIS_CLIENT, RedisClientHolder]
})
export class RedisModule {}
