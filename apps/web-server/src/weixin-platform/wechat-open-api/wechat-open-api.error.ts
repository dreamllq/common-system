import { HttpException, HttpStatus } from '@nestjs/common';

export class WechatOpenApiError extends HttpException {
  constructor(readonly errcode: number, errmsg: string) {
    super({ message: errmsg, code: `91${errcode}` }, HttpStatus.BAD_REQUEST);
  }
}
