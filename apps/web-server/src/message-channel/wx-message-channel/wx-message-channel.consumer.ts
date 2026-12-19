import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';

@Processor('wxMessage')
export class WxMessageChannelConsumer extends WorkerHost {
  private logger = new Logger('WxMessageChannelConsumer');

  async process(job: Job<any>) {
    this.logger.log(`[process] ${job.name} ${JSON.stringify(job.data)}`);
    return {};
  }

  @OnWorkerEvent('active')
  onActive(job: Job) {
    this.logger.log(
      `[OnQueueActive] Processing job ${job.id} of type ${job.name} with data ${JSON.stringify(job.data)}`,
    );
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job, result) {
    this.logger.log(
      `[OnQueueCompleted] Processing job ${job.id} of type ${job.name} with result ${JSON.stringify(result)}`,
    );
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`[OnQueueFailed] Job ${job.id} of type ${job.name} failed: ${err.message}`, err.stack);
  }

  @OnWorkerEvent('error')
  onError(err: Error) {
    this.logger.error(err.message, err.stack);
  }
}
