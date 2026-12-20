import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { WeixinPayCenterService } from './weixin-pay-center.service';

describe('WeixinPayCenterService.getPayParams', () => {
  const createPayParams = vi.fn(() => ({ appId: 'wx-app', timeStamp: '1', nonceStr: 'n', package: 'prepay_id=prepay-1', signType: 'RSA', paySign: 'sig' }));
  const prepayJsapi = vi.fn(async () => 'prepay-1');
  const clientFactory = { load: vi.fn(async () => ({ client: { prepayJsapi, createPayParams }, notifyUrl: 'https://a.test/notify' })) };
  const service = new WeixinPayCenterService(clientFactory as any);

  it('places a jsapi order and signs the call parameters for the app', async () => {
    await expect(
      service.getPayParams('wx-app', '1900009191', {
        description: '公仔',
        out_trade_no: 'ORDER-1',
        total: 100,
        openid: 'o-1',
        attach: 'flag-1'
      })
    ).resolves.toEqual({ appId: 'wx-app', timeStamp: '1', nonceStr: 'n', package: 'prepay_id=prepay-1', signType: 'RSA', paySign: 'sig' });

    expect(clientFactory.load).toHaveBeenCalledWith('1900009191');
    expect(prepayJsapi).toHaveBeenCalledWith({
      appid: 'wx-app',
      description: '公仔',
      outTradeNo: 'ORDER-1',
      notifyUrl: 'https://a.test/notify',
      total: 100,
      openid: 'o-1',
      attach: 'flag-1'
    });
    expect(createPayParams).toHaveBeenCalledWith('wx-app', 'prepay-1');
  });

  it('lets the caller override the notification url', async () => {
    await service.getPayParams('wx-app', '1900009191', { description: '公仔', out_trade_no: 'ORDER-2', total: 1, openid: 'o-1', notify_url: 'https://b.test/notify' });

    expect(prepayJsapi).toHaveBeenLastCalledWith(expect.objectContaining({ outTradeNo: 'ORDER-2', notifyUrl: 'https://b.test/notify' }));
  });
});
