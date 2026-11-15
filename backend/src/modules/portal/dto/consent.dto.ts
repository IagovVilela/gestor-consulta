import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class ConsentDto {
  @IsString()
  type: string;

  @IsBoolean()
  granted: boolean;

  @IsOptional()
  @IsString()
  version?: string;
}
