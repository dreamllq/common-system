import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ChatContactsService } from './chat-contacts/chat-contacts.service';
import { ChatSessionService } from './chat-session/chat-session.service';
import { ChatMessageService } from './chat-message/chat-message.service';
import { ChatMessageTypeEnum } from './chat-message/chat-message.type';
import { ChatContactsTypeEnum } from './chat-contacts/chat-contacts.type';

@Injectable()
export class ChatService {
  constructor(
    private readonly chatContactsService: ChatContactsService,
    private readonly chatSessionService: ChatSessionService,
    private readonly chatMessageService: ChatMessageService
  ) {}

  async assertContactsOwnership(contactsId: string, userId: string) {
    const contacts = await this.chatContactsService.findOne(contactsId);
    if (!contacts || contacts.creator.id !== userId) {
      throw new HttpException({
        message: '无权访问该会话',
        code: 11003
      }, HttpStatus.FORBIDDEN);
    }
    return contacts;
  }

  async sendMessage(data:{id: string, type:ChatMessageTypeEnum, content: string, contactsId: string }, userId: string) {
    const creatorChatContacts = await this.assertContactsOwnership(data.contactsId, userId);
    if (creatorChatContacts.status !== ChatContactsTypeEnum.Passed) {
      throw new HttpException({
        message: '非好友无法发送消息',
        code: 11002
      }, HttpStatus.BAD_REQUEST);
    }

    const toChatContacts = await this.chatContactsService.findWidthFilter({
      contactsId: creatorChatContacts.creator.id,
      creatorId: creatorChatContacts.contacts.id
    });

    if (!toChatContacts) {
      throw new HttpException({
        message: '未添加好友',
        code: 11002
      }, HttpStatus.BAD_REQUEST);
    }


    await this.chatSessionService.create({
      contactsId: creatorChatContacts.id,
      creatorId: creatorChatContacts.creator.id
    });

    if (creatorChatContacts.id !== toChatContacts.id) {
      await this.chatSessionService.create({
        contactsId: toChatContacts.id,
        creatorId: toChatContacts.creator.id
      });
    }

    // if (creatorChatContacts.id !== toChatContacts.id) {
    await this.chatMessageService.createMessage(creatorChatContacts, {
      id: data.id,
      type: data.type,
      content: data.content,
      creator: creatorChatContacts.creator
    });
    // }

    if (creatorChatContacts.id !== toChatContacts.id) {
      await this.chatMessageService.createMessage(toChatContacts, {
        type: data.type,
        content: data.content,
        creator: creatorChatContacts.creator
      });
    }
  }

  async removeContacts(contactsId, creatorId) {
    const contacts = await this.chatContactsService.findOne(contactsId);
    if (!contacts || contacts.creator.id !== creatorId) {
      throw new HttpException({
        message: '无权删除该联系人',
        code: 11003
      }, HttpStatus.FORBIDDEN);
    }
    await this.chatMessageService.removeByContacts({ contactsId });
    await this.chatSessionService.removeByContacts(contactsId, creatorId);
    this.chatContactsService.remove(contactsId, creatorId);
  }
}
