import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LocalStrategy } from './local.strategy';
import { JwtStrategy } from './jwt.strategy';
import { UsersModule } from '../users/users.module';
import { PassportModule } from '@nestjs/passport';
import { IamModule } from 'src/iam/iam.module';
import { AuthController } from './auth.controller';
import { SmsModule } from 'src/sms/sms.module';
import { CustomCacheModule } from 'src/custom-cache/custom-cache.module';
import { WeixinMiniProgramModule } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.module';

@Module({
  imports: [
    UsersModule,
    PassportModule,
    IamModule,
    SmsModule,
    CustomCacheModule,
    WeixinMiniProgramModule
  ],
  providers: [
    AuthService,
    LocalStrategy,
    JwtStrategy
  ],
  controllers: [AuthController],
  exports: [AuthService]
})
export class AuthModule {}