import { Controller } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('feedback')
@ApiBearerAuth()
@Controller({ path: 'tickets/:ticketId/feedback', version: '1' })
export class FeedbackController {}
