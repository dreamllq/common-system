import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UsersBindMobileDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    mobile: string;
    
  @ApiProperty()
  @IsOptional()
  @IsString()
    code: string;
}