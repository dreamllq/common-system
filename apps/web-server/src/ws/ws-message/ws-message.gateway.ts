import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { AuthService } from 'src/auth/auth.service';
import { WsMessageService } from './ws-message.service';
import { WsRoomService } from './ws-room.service';

@WebSocketGateway({ namespace: 'message' })
export class WsMessageGateway implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit {
  private logger = new Logger('WsMessageGateway');

  constructor(
    private readonly wsMessageService: WsMessageService,
    private readonly wsRoomService: WsRoomService,
    private readonly authService: AuthService
  ) {}

  afterInit(namespace) {
    this.wsMessageService.setNamespace(namespace);
  }

  handleConnection(client: Socket) {
    this.logger.log(`[message][connect] ${client.id}`);
    const token = client.handshake?.auth?.token;
    try {
      const authInfo = this.authService.verify(token);
      if (!authInfo?.sub) {
        client.disconnect(true);
        return;
      }
      client.data.userId = authInfo.sub;
      client.join(authInfo.sub);
    } catch (e) {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`[message][disconnect] ${client.id}`);
  }

  @SubscribeMessage('join-room')
  async joinRoom(
    @MessageBody('roomId') roomId: string,
    @ConnectedSocket() client: Socket
  ): Promise<string> {
    const userId = client.data?.userId;
    if (!userId) {
      return 'unauthorized';
    }
    if (roomId === userId || await this.wsRoomService.isRoomOwnedBy(roomId, userId)) {
      this.logger.log(`[message][join-room] ${roomId}`);
      client.join(roomId);
      return '';
    }
    this.logger.warn(`[message][join-room] ${client.id} denied for room ${roomId}`);
    return 'forbidden';
  }

  @SubscribeMessage('leave-room')
  async leaveRoom(
    @MessageBody('roomId') roomId: string,
    @ConnectedSocket() client: Socket
  ): Promise<string> {
    const userId = client.data?.userId;
    if (!userId) {
      return 'unauthorized';
    }
    if (roomId === userId || await this.wsRoomService.isRoomOwnedBy(roomId, userId)) {
      this.logger.log(`[message][leave-room] ${roomId}`);
      client.leave(roomId);
      return '';
    }
    return 'forbidden';
  }
}
