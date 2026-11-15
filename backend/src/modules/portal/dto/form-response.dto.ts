import { IsObject, IsOptional, IsString } from 'class-validator';

export class FormResponseDto {
  @IsString()
  templateCode: string;

  @IsObject()
  answers: Record<string, unknown>;

  @IsOptional()
  @IsString()
  consultaId?: string;
}
