import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum TicketStatus {
  PENDING = 'PENDING',
  OPEN = 'OPEN',
  HOLD = 'HOLD',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  REOPEN = 'REOPEN',
}

export class UpdateTicketStatusDto {
  @IsEnum(TicketStatus)
  status!: TicketStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
