import { Controller, HttpStatus, HttpException, Param, Post, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SmsService } from './sms.service';
import { SmsTypeEnum } from './types';
import { Public } from 'src/common/decorators/public.decorator';

const SMS_TYPES = Object.values(SmsTypeEnum) as string[];

@ApiTags('sms')
@UseInterceptors(new TransformInterceptor())
@Public()
@Controller('sms')
export class SmsController {
  constructor(private readonly smsService: SmsService) {}

  @ApiOperation({
    summary: '发送验证码',
    operationId: 'sendCode'
  })
  @ApiParam({ name: 'phone' })
  @ApiParam({
    name: 'type',
    enum: SmsTypeEnum
  })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(':type/:phone')
  async sendCode(@Param('phone') phone, @Param('type') type) {
    if (!SMS_TYPES.includes(type)) {
      throw new HttpException({ message: '不支持的验证码类型' }, HttpStatus.BAD_REQUEST);
    }
    await this.smsService.sendValidCode(phone, type);
  }
}
