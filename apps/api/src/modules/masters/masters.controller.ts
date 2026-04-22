import { Controller } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('masters')
@ApiBearerAuth()
@Controller({ path: 'masters', version: '1' })
export class MastersController {}
