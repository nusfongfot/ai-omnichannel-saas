import { Injectable } from '@nestjs/common';
import { Conversation } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BaseRepository } from '../common/repositories/base.repository';
import { QueryConversationDto } from './dto/chat.dto';

@Injectable()
export class ChatRepository extends BaseRepository<Conversation> {
  protected readonly modelName = 'conversation';

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createChannel(data: {
    workspaceId: string;
    platform: string;
    channelName: string;
    externalId: string;
    accessToken: string;
    isAutoReply?: boolean;
  }) {
    return this.prisma.channel.create({ data });
  }

  async findChannelsByWorkspace(workspaceId: string) {
    return this.prisma.channel.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findChannelByExternalId(platform: string, externalId: string) {
    return this.prisma.channel.findFirst({
      where: {
        platform,
        externalId,
      },
    });
  }

  async findChannelById(channelId: string, workspaceId: string) {
    return this.prisma.channel.findFirst({
      where: { id: channelId, workspaceId },
    });
  }

  // --- จัดการ Conversation (Unified Inbox) ---
  async findPaginatedConversations(
    workspaceId: string,
    query: QueryConversationDto,
  ) {
    const baseWhere: Record<string, any> = {
      channel: { workspaceId }, // ดึงเฉพาะห้องแชทที่เป็นของร้านนี้
    };

    if (query.status) {
      baseWhere.status = query.status;
    }

    query.sortBy = query.sortBy === 'createdAt' ? 'updatedAt' : query.sortBy;

    return this.paginate(query, {
      baseWhere,
      searchFields: ['customerName', 'customerExternalId'],
      include: {
        channel: { select: { platform: true, channelName: true } },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async findOrCreateConversation(params: {
    channelId: string;
    customerExternalId: string;
    customerName?: string;
    defaultAutoPilot: boolean;
  }) {
    let conversation = await this.prisma.conversation.findUnique({
      where: {
        channelId_customerExternalId: {
          channelId: params.channelId,
          customerExternalId: params.customerExternalId,
        },
      },
    });

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          channelId: params.channelId,
          customerExternalId: params.customerExternalId,
          customerName: params.customerName || 'ลูกค้าทั่วไป',
          isAutoPilot: params.defaultAutoPilot,
        },
      });
    }

    return conversation;
  }

  async findConversationWithWorkspaceCheck(
    conversationId: string,
    workspaceId: string,
  ) {
    return this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        channel: { workspaceId },
      },
      include: { channel: true },
    });
  }

  async createMessage(data: {
    conversationId: string;
    senderType: 'CUSTOMER' | 'AI' | 'ADMIN';
    content: string;
    aiSuggestedReply?: string;
  }) {
    const message = await this.prisma.message.create({ data });
    let unreadCount: number | { increment: number } | undefined;

    if (data.senderType === 'CUSTOMER') {
      unreadCount = { increment: 1 };
    } else if (data.senderType === 'ADMIN') {
      unreadCount = 0;
    }

    const updatedConversation = await this.prisma.conversation.update({
      where: { id: data.conversationId },
      data: { updatedAt: new Date(), unreadCount },
    });

    return { message, updatedConversation };
  }

  async getMessages(conversationId: string, limit = 50) {
    return this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  async getRecentHistoryForAI(conversationId: string, limit = 8) {
    const recent = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    // กลับด้านจาก เก่า -> ใหม่ เพื่อให้ AI อ่านตามลำดับเวลาจริง
    return recent.reverse().map((m) => ({
      role: m.senderType as 'CUSTOMER' | 'AI' | 'ADMIN',
      content: m.content,
    }));
  }
}
