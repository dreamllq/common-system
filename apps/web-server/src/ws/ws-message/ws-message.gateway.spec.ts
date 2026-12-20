import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { WsMessageGateway } from './ws-message.gateway';

describe('WsMessageGateway', () => {
  let wsMessageService: { setNamespace: Mock };
  let wsRoomService: { isRoomOwnedBy: Mock };
  let authService: { verifyAccessToken: Mock };
  let gateway: WsMessageGateway;

  const createClient = (token?: string, cookie?: string) => ({
    id: 'socket-1',
    handshake: { auth: token ? { token } : {}, headers: cookie ? { cookie } : {} },
    data: {} as Record<string, unknown>,
    join: vi.fn(),
    leave: vi.fn(),
    disconnect: vi.fn()
  });

  beforeEach(() => {
    wsMessageService = { setNamespace: vi.fn() };
    wsRoomService = { isRoomOwnedBy: vi.fn() };
    authService = { verifyAccessToken: vi.fn().mockResolvedValue({ id: 'u1', sessionId: 's1', authMode: 'bearer' }) };
    gateway = new WsMessageGateway(wsMessageService as any, wsRoomService as any, authService as any);
  });

  it('hands the namespace to the message service on init', () => {
    const namespace = { to: vi.fn() };

    gateway.afterInit(namespace as any);

    expect(wsMessageService.setNamespace).toHaveBeenCalledWith(namespace);
  });

  describe('handleConnection', () => {
    beforeEach(() => {
      vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    it('joins the room named after the authenticated user id', async () => {
      const client = createClient('token');

      await gateway.handleConnection(client as any);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith('token');
      expect(client.data.userId).toBe('u1');
      expect(client.join).toHaveBeenCalledWith('u1');
      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it('takes the access token from the auth cookie of a browser handshake', async () => {
      const client = createClient(undefined, 'other=1; lws_access_token=from-cookie; x=2');

      await gateway.handleConnection(client as any);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith('from-cookie');
      expect(client.join).toHaveBeenCalledWith('u1');
    });

    it('disconnects a socket whose session is invalid', async () => {
      authService.verifyAccessToken.mockRejectedValue(new HttpException({}, HttpStatus.UNAUTHORIZED));
      const client = createClient('expired');

      await gateway.handleConnection(client as any);

      expect(client.join).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalledWith(true);
    });

    it('disconnects a socket without any credential', async () => {
      authService.verifyAccessToken.mockRejectedValueOnce(new HttpException({}, HttpStatus.UNAUTHORIZED));
      const client = createClient();

      await gateway.handleConnection(client as any);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(undefined);
      expect(client.join).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalledWith(true);
    });
  });

  describe('joinRoom', () => {
    let loggerSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(async () => {
      loggerSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const client = createClient('token');
      await gateway.handleConnection(client as any);
    });

    it('joins the own user room', async () => {
      const client = createClient('token');
      client.data.userId = 'u1';

      await expect(gateway.joinRoom('u1', client as any)).resolves.toBe('');
      expect(client.join).toHaveBeenCalledWith('u1');
    });

    it('joins an ai session room owned by the user', async () => {
      wsRoomService.isRoomOwnedBy.mockResolvedValue(true);
      const client = createClient('token');
      client.data.userId = 'u1';

      await expect(gateway.joinRoom('session-1', client as any)).resolves.toBe('');
      expect(wsRoomService.isRoomOwnedBy).toHaveBeenCalledWith('session-1', 'u1');
      expect(client.join).toHaveBeenCalledWith('session-1');
    });

    it('denies rooms that belong to somebody else', async () => {
      wsRoomService.isRoomOwnedBy.mockResolvedValue(false);
      const client = createClient('token');
      client.data.userId = 'u1';

      await expect(gateway.joinRoom('victim-room', client as any)).resolves.toBe('forbidden');
      expect(client.join).not.toHaveBeenCalled();
    });

    it('denies unauthenticated sockets', async () => {
      const client = createClient('token');

      await expect(gateway.joinRoom('u1', client as any)).resolves.toBe('unauthorized');
      expect(client.join).not.toHaveBeenCalled();
    });
  });

  describe('leaveRoom', () => {
    beforeEach(() => {
      vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    it('leaves an authorized room', async () => {
      const client = createClient('token');
      client.data.userId = 'u1';

      await expect(gateway.leaveRoom('u1', client as any)).resolves.toBe('');
      expect(client.leave).toHaveBeenCalledWith('u1');
    });

    it('denies rooms that belong to somebody else', async () => {
      const client = createClient('token');
      client.data.userId = 'u1';

      await expect(gateway.leaveRoom('victim-room', client as any)).resolves.toBe('forbidden');
      expect(client.leave).not.toHaveBeenCalled();
    });
  });
});
