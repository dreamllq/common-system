import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';

@Injectable()
export class WsMessageChannelQueueService {
  private logger = new Logger('WsMessageChannelService');
  constructor(
    @InjectQueue('wsMessage') private messageQueue: Queue
  ) {}

  async add(data: {to:string, [index:string]:any}) {
    this.logger.log(`[Queue add] ${JSON.stringify(data)}`);
    const job = await this.messageQueue.add('sendMessage', data);
    return job;
  }
}
