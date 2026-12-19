import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { redisInsStore } from 'cache-manager-ioredis-yet';
import { CustomCacheService } from './custom-cache.service';
import { REDIS_CLIENT, RedisModule } from 'src/redis/redis.module';

@Module({
  imports: [
    CacheModule.registerAsync({
      imports: [RedisModule],
      inject: [REDIS_CLIENT],
      useFactory: async (client) => ({ store: redisInsStore(client) })
    })
  ],
  providers: [CustomCacheService],
  exports: [CustomCacheService]
})
export class CustomCacheModule {}
