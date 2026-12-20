import { io } from 'socket.io-client';
import type { Mock } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/auth-session', () => ({ ensureAuthenticated: vi.fn(), REFRESH_MARGIN_MS: 60_000 }));

import { ensureAuthenticated } from '@/services/auth-session';
import { RECONNECT_DELAY_MS } from './message-client';

const socket = { on: vi.fn(), emit: vi.fn(), connect: vi.fn() };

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
    socket.connect.mockReset();
    vi.mocked(ensureAuthenticated).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('connects to the message namespace with the session cookie and no credential in javascript', async () => {
    await loadClient();

    expect(io).toHaveBeenCalledWith('/message');
    expect(Object.keys(handlers())).toEqual(['connect', 'disconnect', 'message']);
  });

  it('returns the same client on every call', async () => {
    const useClient = await import('./message-client');

    expect(useClient.useMessageSocketClient()).toBe(useClient.useMessageSocketClient());
  });

  it('tracks the connection state', async () => {
    const client = await loadClient();

    handlers().connect();
    expect(client.connected.value).toBe(true);

    handlers().disconnect('transport close');
    expect(client.connected.value).toBe(false);
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('reconnects with a refreshed session after the server dropped the expired socket', async () => {
    vi.useFakeTimers();
    vi.mocked(ensureAuthenticated).mockResolvedValue(true);
    const client = await loadClient();

    handlers().disconnect('io server disconnect');
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MS);

    expect(ensureAuthenticated).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);

    handlers().connect();
    await vi.advanceTimersByTimeAsync(1000);
    expect(client.connected.value).toBe(true);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it('stops reconnecting when the session cannot be refreshed', async () => {
    vi.useFakeTimers();
    vi.mocked(ensureAuthenticated).mockResolvedValue(false);
    await loadClient();

    handlers().disconnect('io server disconnect');
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MS * 10);

    expect(ensureAuthenticated).toHaveBeenCalledTimes(1);
    expect(socket.connect).not.toHaveBeenCalled();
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
