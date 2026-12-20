import { describe, expect, it } from 'vitest';
import { callbackNotice, providerLabel, sortedProviders } from './third-party';

describe('third-party login helpers', () => {
  it('names the platforms in words', () => {
    expect(providerLabel('dingtalk')).toBe('钉钉');
    expect(providerLabel('unknown')).toBe('unknown');
  });

  it('lists the platforms in the order of the login buttons', () => {
    expect(sortedProviders([
      { provider: 'feishu', name: 'f' },
      { provider: 'qq', name: 'q' },
      { provider: 'wechat', name: 'w' }
    ]).map(item => item.provider)).toEqual([
      'wechat',
      'qq',
      'feishu'
    ]);
  });

  it('turns what the callback appends into a notice', () => {
    expect(callbackNotice({ error: '11031', message: '还没有绑定' })).toEqual({ type: 'error', text: '还没有绑定' });
    expect(callbackNotice({ error: '11030' })).toEqual({ type: 'error', text: '第三方登录失败（11030）' });
    expect(callbackNotice({ bound: 'qq' })).toEqual({ type: 'success', text: '已绑定QQ账号' });
    expect(callbackNotice({})).toBeNull();
  });
});
