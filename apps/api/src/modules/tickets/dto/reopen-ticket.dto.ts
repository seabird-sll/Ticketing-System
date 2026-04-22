import { IsString, MaxLength, MinLength } from 'class-validator';

export class ReopenTicketDto {
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}
