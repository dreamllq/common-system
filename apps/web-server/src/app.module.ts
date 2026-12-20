import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { FileModule } from './file/file.module';
import { InitializationModule } from './initialization/initialization.module';
import { ResourcesModule } from './resources/resources.module';
import { RolesModule } from './roles/roles.module';
import { SessionModule } from './session/session.module';
import { ScheduleModule } from '@nestjs/schedule';
import { SmsModule } from './sms/sms.module';
import { SettingModule } from './setting/setting.module';
import { CustomCacheModule } from './custom-cache/custom-cache.module';
import { WeixinModule } from './weixin/weixin.module';
import { WeixinOfficialAccountModule } from './weixin-platform/weixin-official-account/weixin-official-account.module';
import { WeixinOfficialAccountOauthModule } from './weixin-platform/weixin-official-account-oauth/weixin-official-account-oauth.module';
import { WeixinMiniProgramModule } from './weixin-platform/weixin-mini-program/weixin-mini-program.module';
import { AddressModule } from './address/address.module';
import { AreaModule } from './area/area.module';
import { ForumModule } from './forum/forum.module';
import { MallModule } from './mall/mall.module';
import { WeixinOfficialAccountNotifyModule } from './weixin-platform/weixin-official-account-notify/weixin-official-account-notify.module';
import { WeixinPlatformUserModule } from './weixin-platform/weixin-platform-user/weixin-platform-user.module';
import { ChatModule } from './chat/chat.module';
import { WeixinPayCenterNotifyModule } from './weixin-platform/weixin-pay-center-notify/weixin-pay-center-notify.module';
import { WeixinPayCenterModule } from './weixin-platform/weixin-pay-center/weixin-pay-center.module';
import { WsMessageChannelModule } from './message-channel/ws-message-channel/ws-message-channel.module';
import { BullModule } from '@nestjs/bullmq';
import { RedisModule } from './redis/redis.module';
import { REDIS_CLIENT } from './redis/redis.module';
import { SmsMessageChannelModule } from './message-channel/sms-message-channel/sms-message-channel.module';
import { WxMessageChannelModule } from './message-channel/wx-message-channel/wx-message-channel.module';
import { WsMessageChannelQueueModule } from './message-channel/ws-message-channel-queue/ws-message-channel-queue.module';
import { WsMessageModule } from './ws/ws-message/ws-message.module';
import { SmsMessageChannelQueueModule } from './message-channel/sms-message-channel-queue/sms-message-channel-queue.module';
import { WxMessageChannelQueueModule } from './message-channel/wx-message-channel-queue/wx-message-channel-queue.module';
import { DepartmentModule } from './department/department.module';
import { AuditModule } from './audit/audit.module';
import { AiModule } from './ai/ai.module';
import { FsModule } from './fs/fs.module';
import { BiModule } from './bi/bi.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { PermissionsGuard } from './auth/guards/permissions.guard';
import { ActiveUserGuard, CsrfGuard, PasswordChangeGuard, StepUpGuard } from './iam/guards/request-guards';
import { IamModule } from './iam/iam.module';
import { AuditInterceptor } from './audit/audit.interceptor';
import { SensitiveFieldsInterceptor } from './iam/authz/sensitive-fields.interceptor';
import { envValidationSchema } from './config/env.validation';
import { dataSourceOptions } from './data-source';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
      validationOptions: { libraryOptions: { abortEarly: false } }
    }),
    TypeOrmModule.forRoot({
      ...dataSourceOptions,
      migrations: [],
      autoLoadEntities: true,
      synchronize: process.env.LWS_DB_SYNCHRONIZE === '1',
      maxQueryExecutionTime: 1000,
      logger: 'simple-console'
    }),
    BullModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS_CLIENT],
      useFactory: (client) => ({ connection: client })
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 300
      }
    ]),
    ScheduleModule.forRoot(),
    IamModule,
    AuthModule,
    UsersModule,
    FileModule,
    InitializationModule,
    ResourcesModule,
    RolesModule,
    SessionModule,
    SmsModule,
    SettingModule,
    CustomCacheModule,
    WeixinModule,
    WeixinOfficialAccountModule,
    WeixinOfficialAccountOauthModule,
    WeixinMiniProgramModule,
    WeixinPlatformUserModule,
    WeixinOfficialAccountNotifyModule,
    WeixinPayCenterNotifyModule,
    WeixinPayCenterModule,
    AddressModule,
    AreaModule,
    ForumModule,
    MallModule,
    ChatModule,
    WsMessageModule,
    WsMessageChannelModule,
    WsMessageChannelQueueModule,
    SmsMessageChannelModule,
    SmsMessageChannelQueueModule,
    WxMessageChannelModule,
    WxMessageChannelQueueModule,
    DepartmentModule,
    AuditModule,
    AiModule,
    FsModule,
    BiModule
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard
    },
    {
      provide: APP_GUARD,
      useClass: ActiveUserGuard
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard
    },
    {
      provide: APP_GUARD,
      useClass: PasswordChangeGuard
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard
    },
    {
      provide: APP_GUARD,
      useClass: StepUpGuard
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: SensitiveFieldsInterceptor
    }
  ]
})
export class AppModule {}
