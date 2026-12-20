import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { ChatMessageCreateDto } from './dtos/create.dto';
import { ChatMessageService } from './chat-message.service';
import { ChatMessageGetDto } from './dtos/get.dto';
import { ChatMessageGetResponse } from './responses/get.res';
import { ChatService } from '../chat.service';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';

@AuthenticatedOnly()
@AuthenticatedOnly()
@ApiTags('chatMessage')
@UseInterceptors(new TransformInterceptor())
@Controller('chat/message')
export class ChatMessageController {
  constructor(
    private readonly chatMessageService: ChatMessageService,
    private readonly chatService: ChatService
  ) {}

  @ApiOperation({
    summary: '发送聊天',
    operationId: 'create'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: ChatMessageCreateDto, @Req() req) {
    return this.chatService.sendMessage({
      contactsId: dto.contactsId,
      content: dto.content,
      type: dto.type,
      id: dto.id
    }, req.user.id);
  }

  @ApiOperation({
    summary: '游标分页',
    operationId: 'findWithCursor'
  })
  @ApiOkResponse({ type: ChatMessageGetResponse })
  @Get('cursor')
  findWithCursor(@Query() dto: ChatMessageGetDto, @Req() req) {
    return this.chatService.assertContactsOwnership(dto.contactsId, req.user.id)
      .then(() => this.chatMessageService.findWithCursor(dto));
  }
}
