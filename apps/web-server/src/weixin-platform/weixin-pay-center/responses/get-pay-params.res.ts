import { ApiProperty } from '@nestjs/swagger';

export class WeixinPayCenterGetPayParamsResult {
  @ApiProperty()
    appId: string;
  @ApiProperty()
    timeStamp: string;
  @ApiProperty()
    nonceStr: string;
  @ApiProperty()
    package: string;
  @ApiProperty()
    signType: string;
  @ApiProperty()
    paySign: string;
}

export class WeixinPayCenterGetPayParamsResponse {
  @ApiProperty()
    code: number;
  @ApiProperty()
    message: string;
  @ApiProperty({ type: WeixinPayCenterGetPayParamsResult })
    data: WeixinPayCenterGetPayParamsResult;
}
