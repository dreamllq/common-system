import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiProduces, ApiResponse, ApiTags, ApiExcludeEndpoint } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { FsService } from '../fs.service';
import { getType } from 'mime';

@ApiTags('f-static')
@Public()
@Controller('fs/static')
export class FsStaticController {
  constructor(private readonly fsService: FsService) {}

  @ApiExcludeEndpoint(true)
  @Get('*splat')
  async static(@Param('splat') requestedPath: string, @Res({ passthrough: true }) res) {
    const f = await this.fsService.findByPath(decodeURIComponent(requestedPath));
    const file = f.fileDetail.file;
  
    res.set({
      'accept-ranges': 'bytes',
      'cache-control': `max-age=${10 * 365 * 24 * 60 * 60}`,
      'expires': 'Mon, 26 Jun 2123 14:00:56 GMT',
      'content-type': getType(`${file.originFileName || file.name}.${file.ext}`),
      'Content-Disposition': 'inline' 
    });
    return new StreamableFile(file.content.buffer);
  }
  
}
