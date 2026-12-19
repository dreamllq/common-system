import { Module } from '@nestjs/common';
import { WsMessageService } from './ws-message.service';
import { WsRoomService } from './ws-room.service';
import { WsMessageGateway } from './ws-message.gateway';
import { AuthModule } from 'src/auth/auth.module';

@Module({
  imports: [AuthModule],
  providers: [WsMessageService, WsRoomService, WsMessageGateway],
  exports: [WsMessageService]
})
export class WsMessageModule {}
