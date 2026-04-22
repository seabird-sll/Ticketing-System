import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AttachmentsController } from './attachments.controller';
import { AttachmentsService } from './attachments.service';
import { MinioService } from './minio.service';
import { AttachmentProcessor } from './attachments.processor';

@Module({
  imports: [BullModule.registerQueue({ name: 'attachments' })],
  controllers: [AttachmentsController],
  providers: [AttachmentsService, MinioService, AttachmentProcessor],
  exports: [AttachmentsService, MinioService],
})
export class AttachmentsModule {}
