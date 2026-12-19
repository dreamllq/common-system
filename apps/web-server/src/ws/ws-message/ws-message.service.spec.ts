import { Logger } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { WsMessageService } from './ws-message.service';

describe('WsMessageService', () => {
  let emitWithAck: Mock;
  let timeout: Mock;
  let to: Mock;
  let service: WsMessageService;

  beforeEach(() => {
    emitWithAck = vi.fn().mockResolvedValue(['ack']);
    timeout = vi.fn(() => ({ emitWithAck }));
    to = vi.fn(() => ({ timeout }));
    service = new WsMessageService();
    service.setNamespace({ to } as any);
  });

  it('emits a message with a unique id to the target room and waits for acks', async () => {
    await expect(service.send('u1', { module: 'chat', command: 'newMessage' })).resolves.toEqual(['ack']);

    expect(to).toHaveBeenCalledWith('u1');
    expect(timeout).toHaveBeenCalledWith(10000);

    const [event, payload] = emitWithAck.mock.calls[0];
    expect(event).toBe('message');
    expect(payload).toEqual({
      wid: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
      module: 'chat',
      command: 'newMessage'
    });
  });

  it('uses a different message id for every message', async () => {
    await service.send('u1', {});
    await service.send('u1', {});

    const ids = emitWithAck.mock.calls.map(call => call[1].wid);
    expect(new Set(ids).size).toBe(2);
  });

  it('logs and swallows a delivery error', async () => {
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    emitWithAck.mockRejectedValue(new Error('operation has timed out'));

    await expect(service.send('u1', {})).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith('operation has timed out', expect.any(String));
  });
});
