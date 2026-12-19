import { CustomCacheService } from './custom-cache.service';
import { redisStore } from 'cache-manager-redis-store';
import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';

@Module({
  imports: [
    CacheModule.register({
      // @ts-expect-error NestJS 9 types expect the cache-manager 4 store signature
      store: async () => await redisStore({
        socket: {
          host: process.env.LWS_REDIS_HOST,
          port: Number(process.env.LWS_REDIS_PORT)
        }
      })
    })
  ],
  providers: [CustomCacheService],
  exports: [CustomCacheService]
})
export class CustomCacheModule {}
