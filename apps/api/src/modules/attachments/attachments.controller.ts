import { Controller } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('attachments')
@ApiBearerAuth()
@Controller({ path: 'attachments', version: '1' })
export class AttachmentsController {}
