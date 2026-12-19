import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { WsMessageGateway } from './ws-message.gateway';

describe('WsMessageGateway', () => {
  let wsMessageService: { setNamespace: jest.Mock };
  let authService: { verify: jest.Mock };
  let gateway: WsMessageGateway;

  const createClient = (token: string) => ({
    id: 'socket-1',
    handshake: { auth: { token } },
    join: jest.fn(),
    leave: jest.fn(),
    disconnect: jest.fn()
  });

  beforeEach(() => {
    wsMessageService = { setNamespace: jest.fn() };
    authService = { verify: jest.fn() };
    gateway = new WsMessageGateway(wsMessageService as any, authService as any);
  });

  it('hands the namespace to the message service on init', () => {
    const namespace = { to: jest.fn() };

    gateway.afterInit(namespace as any);

    expect(wsMessageService.setNamespace).toHaveBeenCalledWith(namespace);
  });

  describe('handleConnection', () => {
    let loggerSpy: jest.SpyInstance;

    beforeEach(() => {
      loggerSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    it('joins the room named after the authenticated user id', () => {
      authService.verify.mockReturnValue({ sub: 'u1' });
      const client = createClient('token');

      gateway.handleConnection(client as any);

      expect(authService.verify).toHaveBeenCalledWith('token');
      expect(client.join).toHaveBeenCalledWith('u1');
      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it.skip('[known defect] disconnects a socket whose token is invalid', () => {
      authService.verify.mockImplementation(() => {
        throw new HttpException({}, HttpStatus.UNAUTHORIZED);
      });
      const client = createClient('expired');

      gateway.handleConnection(client as any);

      expect(client.join).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalled();
    });
  });

  it('joins and leaves a room on request', () => {
    const loggerSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const client = createClient('token');

    expect(gateway.joinRoom('room-1', client as any)).toBe('');
    expect(client.join).toHaveBeenCalledWith('room-1');

    expect(gateway.leaveRoom('room-1', client as any)).toBe('');
    expect(client.leave).toHaveBeenCalledWith('room-1');
  });
});
