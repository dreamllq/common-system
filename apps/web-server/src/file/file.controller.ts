import { Controller, Get, Post, UseInterceptors, UploadedFile, UploadedFiles, Param } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { FileUploadDto } from './dtos/file-upload.dto';
import { FilesUploadDto } from './dtos/files-upload.dto';
import { FileService } from './file.service';
import { FileUploadResponse } from './responses/file-upload.res';
import { FileGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

const UPLOAD_LIMITS = { fileSize: 20 * 1024 * 1024 };

@ApiTags('file')
@UseInterceptors(new TransformInterceptor())
@Controller('file')
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @ApiOperation({ operationId: 'uploadFile' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FileUploadDto })
  @ApiOkResponse({ type: FileUploadResponse })
  @RequirePermissions('file_write')
  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: UPLOAD_LIMITS }))
  async uploadFile(@UploadedFile() file: Express.Multer.File) {
    const id = await this.fileService.create(file);
    const entity = await this.fileService.findOne(id);
    return {
      url: `/api/file/static/${id}`,
      fileId: id,
      entity
    };
  }

  @ApiOperation({ operationId: 'uploadFiles' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FilesUploadDto })
  @RequirePermissions('file_write')
  @Post('uploads')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: UPLOAD_LIMITS }))
  async uploadFiles(@UploadedFiles() files: Array<Express.Multer.File>) {
    const ids = await Promise.all(files.map(file => this.fileService.create(file)));
    const entities = await Promise.all(ids.map(id => this.fileService.findOne(id)));
    return {
      urls: ids.map((id, index) => ({
        url: `/api/file/static/${id}`,
        fileId: id,
        entity: entities[index]
      }))
    };
  }

  @ApiOperation({
    summary: '获取id文件信息',
    operationId: 'get'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: FileGetResponse })
  @RequirePermissions('file_read')
  @Get(':id')
  get(@Param('id') id) {
    return this.fileService.findOne(id);
  }
}
