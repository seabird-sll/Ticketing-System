import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';

@Processor('attachments')
export class AttachmentProcessor extends WorkerHost {
  async process(_job: Job): Promise<void> {
    return;
  }
}
