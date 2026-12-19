import { IsBoolean, IsOptional, IsString, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToBoolean, ToStringArray } from 'src/common/decorators/transforms.decorator';

export class GetJssdkSignatureDto {
  @ApiProperty({ type: Boolean })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    debug:boolean;
  
  @ApiProperty({ type: String })
  @IsOptional()
  @IsString()
    url:string;

  @ApiProperty({ type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsArray()
  @IsString({ each: true })
    jsApiList: string[];
}