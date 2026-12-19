import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, IsObject, IsOptional } from 'class-validator';

class StoreItem {
  @ApiProperty()
  @IsString()
    key:string;
    
  @ApiProperty()
  @IsString()
    value:string;
}

export class SettingSetDto {
  @ApiProperty({ type: [StoreItem] })
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
    data: StoreItem[];
}