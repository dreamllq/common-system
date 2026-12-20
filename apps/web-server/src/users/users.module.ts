import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { Password } from './password.entity';
import { RolesModule } from 'src/roles/roles.module';
import { SmsModule } from 'src/sms/sms.module';
import { WeixinMiniProgramModule } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.module';
import { WeixinPlatformUserModule } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.module';
import { IamModule } from 'src/iam/iam.module';
import { DepartmentModule } from 'src/department/department.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Password]),
    RolesModule,
    WeixinPlatformUserModule,
    SmsModule,
    WeixinMiniProgramModule,
    IamModule,
    DepartmentModule
  ],
  providers: [UsersService],
  exports: [UsersService],
  controllers: [UsersController]
})
export class UsersModule {}