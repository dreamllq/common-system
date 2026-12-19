import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { WsMessageGateway } from './ws-message.gateway';

describe('WsMessageGateway', () => {
  let wsMessageService: { setNamespace: jest.Mock };
  let wsRoomService: { isRoomOwnedBy: jest.Mock };
  let authService: { verify: jest.Mock };
  let gateway: WsMessageGateway;

  const createClient = (token: string) => ({
    id: 'socket-1',
    handshake: { auth: { token } },
    data: {} as Record<string, unknown>,
    join: jest.fn(),
    leave: jest.fn(),
    disconnect: jest.fn()
  });

  beforeEach(() => {
    wsMessageService = { setNamespace: jest.fn() };
    wsRoomService = { isRoomOwnedBy: jest.fn() };
    authService = { verify: jest.fn() };
    gateway = new WsMessageGateway(wsMessageService as any, wsRoomService as any, authService as any);
  });

  it('hands the namespace to the message service on init', () => {
    const namespace = { to: jest.fn() };

    gateway.afterInit(namespace as any);

    expect(wsMessageService.setNamespace).toHaveBeenCalledWith(namespace);
  });

  describe('handleConnection', () => {
    beforeEach(() => {
      jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    it('joins the room named after the authenticated user id', () => {
      authService.verify.mockReturnValue({ sub: 'u1' });
      const client = createClient('token');

      gateway.handleConnection(client as any);

      expect(authService.verify).toHaveBeenCalledWith('token');
      expect(client.data.userId).toBe('u1');
      expect(client.join).toHaveBeenCalledWith('u1');
      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it('disconnects a socket whose token is invalid', () => {
      authService.verify.mockImplementation(() => {
        throw new HttpException({}, HttpStatus.UNAUTHORIZED);
      });
      const client = createClient('expired');

      gateway.handleConnection(client as any);

      expect(client.join).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalledWith(true);
    });

    it('disconnects a socket without a usable subject', () => {
      authService.verify.mockReturnValue({});
      const client = createClient('token');

      gateway.handleConnection(client as any);

      expect(client.join).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalledWith(true);
    });
  });

  describe('joinRoom', () => {
    let loggerSpy: jest.SpyInstance;

    beforeEach(() => {
      loggerSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const client = createClient('token');
      authService.verify.mockReturnValue({ sub: 'u1' });
      gateway.handleConnection(client as any);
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
      jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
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
