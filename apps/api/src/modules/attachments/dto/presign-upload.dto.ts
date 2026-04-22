import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class PresignUploadDto {
  @IsString()
  filename!: string;

  @IsString()
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  size!: number;

  @IsOptional()
  @IsUUID()
  ticketId?: string;
}
