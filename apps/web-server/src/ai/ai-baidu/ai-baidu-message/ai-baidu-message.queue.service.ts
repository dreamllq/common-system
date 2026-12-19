import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';

@Injectable()
export class AiBaiduMessageQueueService {
  private logger = new Logger('AiBaiduMessageQueueService');
  constructor(
    @InjectQueue('aiBaiduMessage') private messageQueue: Queue
  ) {}

  async add(data: {mid: string}) {
    this.logger.log(`[Queue add] ${JSON.stringify(data)}`);
    const job = await this.messageQueue.add('chatMessage', data);
    return job;
  }
}
