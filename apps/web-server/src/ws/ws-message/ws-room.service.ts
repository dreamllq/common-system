import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AiAliyunSession } from 'src/ai/ai-aliyun/ai-aliyun-session/entities/ai-aliyun-session.entity';
import { AiBaiduSession } from 'src/ai/ai-baidu/ai-baidu-session/entities/ai-baidu-session.entity';

@Injectable()
export class WsRoomService {
  private logger = new Logger('WsRoomService');

  constructor(private readonly dataSource: DataSource) {}

  async isRoomOwnedBy(roomId: string, userId: string): Promise<boolean> {
    if (!roomId || !userId) {
      return false;
    }

    for (const entity of [AiAliyunSession, AiBaiduSession]) {
      try {
        const session = await this.dataSource.getRepository(entity).findOne({
          where: { id: roomId },
          relations: { creator: true }
        });
        if (session?.creator?.id === userId) {
          return true;
        }
      } catch (e) {
        this.logger.warn(`room ownership lookup failed for ${roomId}: ${(e as Error).message}`);
      }
    }
    return false;
  }
}
