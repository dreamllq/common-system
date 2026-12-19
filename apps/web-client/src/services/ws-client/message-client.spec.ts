import { io } from 'socket.io-client';
import type { Mock } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/services/token';

const socket = { on: vi.fn(), emit: vi.fn() };

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => socket)
}));

const handlers = () => Object.fromEntries(socket.on.mock.calls.map(([event, handler]) => [event, handler]));

const loadClient = async () => {
  vi.resetModules();
  return (await import('./message-client')).useMessageSocketClient();
};

describe('useMessageSocketClient', () => {
  beforeEach(() => {
    socket.on.mockReset();
    socket.emit.mockReset();
    setToken('token-a');
  });

  it('connects to the message namespace with a token provider', async () => {
    await loadClient();

    expect(io).toHaveBeenCalledWith('/message', { auth: expect.any(Function) });
    expect(Object.keys(handlers())).toEqual(['connect', 'disconnect', 'message']);
  });

  it('returns the same client on every call', async () => {
    const useClient = await import('./message-client');

    expect(useClient.useMessageSocketClient()).toBe(useClient.useMessageSocketClient());
  });

  it('sends the current token on every connection attempt', async () => {
    await loadClient();
    setToken('token-b');

    const auth = (io as unknown as Mock).mock.calls[0][1].auth;
    const resolved = await new Promise((resolve) => auth(resolve));

    expect(resolved).toEqual({ token: 'token-b' });
  });

  it('forwards received messages to the observable and acknowledges them', async () => {
    const client = await loadClient();
    const ack = vi.fn();
    const received = firstValueFrom(client.messageObservable);

    handlers().message({ wid: 'w-1', module: 'chat', command: 'newMessage', data: 'hello' }, ack);

    await expect(received).resolves.toEqual({
      wid: 'w-1',
      module: 'chat',
      command: 'newMessage',
      data: 'hello'
    });
    expect(ack).toHaveBeenCalledWith({ wid: 'w-1' });
  });

  it('emits join-room and leave-room with the room id', async () => {
    const client = await loadClient();

    client.joinRoom('u1');
    client.leaveRoom('u1');

    expect(socket.emit).toHaveBeenNthCalledWith(1, 'join-room', { roomId: 'u1' });
    expect(socket.emit).toHaveBeenNthCalledWith(2, 'leave-room', { roomId: 'u1' });
  });
});
