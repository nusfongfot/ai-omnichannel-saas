import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ChatRepository } from './chat.repository';
import { KnowledgeService } from '../knowledge/knowledge.service';
import {
  CreateChannelDto,
  QueryConversationDto,
  SimulateIncomingChatDto,
} from './dto/chat.dto';
import { ChatsGateway } from './chats.gateway';
import { messagingApi } from '@line/bot-sdk';
import { BillingService } from '../billing/billing.service';

interface AutoPilotReplyParams {
  workspaceId: string;
  channel: { platform: string; accessToken: string };
  conversationId: string;
  customerExternalId: string;
  customerText: string;
  aiReplyText: string;
  sources: any[];
  replyToken?: string;
}

interface CoPilotReplyParams {
  workspaceId: string;
  conversationId: string;
  customerText: string;
  aiReplyText: string;
  sources: any[];
}

@Injectable()
export class ChatsService {
  private readonly logger = new Logger(ChatsService.name);

  constructor(
    private readonly chatRepo: ChatRepository,
    private readonly knowledgeService: KnowledgeService,
    private readonly chatsGateway: ChatsGateway,
    private readonly billingService: BillingService,
  ) {}

  private async findConversation(conversationId: string, workspaceId: string) {
    const conv = await this.chatRepo.findConversationWithWorkspaceCheck(
      conversationId,
      workspaceId,
    );
    if (!conv) {
      throw new NotFoundException('ไม่พบห้องแชทนี้ในร้านค้าของคุณ');
    }
    return conv;
  }

  private async getLineCustomerName(
    accessToken: string,
    userId: string,
  ): Promise<string | undefined> {
    try {
      const client = new messagingApi.MessagingApiClient({
        channelAccessToken: accessToken,
      });
      const profile = await client.getProfile(userId);
      return profile.displayName;
    } catch {
      return undefined; // กรณีลูกค้ายังไม่ได้แอดเป็นเพื่อน
    }
  }

  async sendToLinePlatform(
    accessToken: string,
    customerExternalId: string,
    text: string,
    replyToken?: string,
  ) {
    try {
      const client = new messagingApi.MessagingApiClient({
        channelAccessToken: accessToken,
      });

      if (replyToken) {
        await client.replyMessage({
          replyToken,
          messages: [{ type: 'text', text }],
        });
      } else {
        await client.pushMessage({
          to: customerExternalId,
          messages: [{ type: 'text', text }],
        });
      }
    } catch (error) {
      this.logger.error('LINE Send Message Error:', error);
    }
  }

  async sendToFacebookIgPlatform(
    pageAccessToken: string,
    recipientId: string,
    text: string,
  ) {
    try {
      const url = new URL(
        '/v21.0/me/messages',
        ['https://graph', 'facebook', 'com'].join('.'),
      );
      url.searchParams.set('access_token', pageAccessToken);
      const response = await fetch(url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: { text },
        }),
      });

      if (!response.ok) {
        const errData = await response.json();
        this.logger.error('Facebook Send Message Error:', errData);
      }
    } catch (error) {
      this.logger.error('Facebook Graph API Fetch Error:', error);
    }
  }

  async createChannel(workspaceId: string, dto: CreateChannelDto) {
    const existingChannel = await this.chatRepo.findChannelByExternalId(
      dto.platform,
      dto.externalId,
    );

    if (existingChannel) {
      throw new ConflictException(
        'ช่องทางแชทนี้ (Channel ID) ถูกเชื่อมต่อในระบบเรียบร้อยแล้ว',
      );
    }

    return this.chatRepo.createChannel({
      workspaceId,
      ...dto,
    });
  }

  async getChannels(workspaceId: string) {
    return this.chatRepo.findChannelsByWorkspace(workspaceId);
  }

  async getConversations(workspaceId: string, query: QueryConversationDto) {
    return this.chatRepo.findPaginatedConversations(workspaceId, query);
  }

  async getConversationMessages(workspaceId: string, conversationId: string) {
    const conv = await this.findConversation(conversationId, workspaceId);
    const isUnreadRemain = conv.unreadCount > 0;

    if (isUnreadRemain) {
      const updatedConv = await this.chatRepo.update(conversationId, {
        unreadCount: 0,
      });
      this.chatsGateway.emitConversationUpdated(workspaceId, updatedConv);
    }

    const messages = await this.chatRepo.getMessages(conversationId);
    return {
      conversation: { ...conv, unreadCount: 0 },
      messages,
    };
  }

  async sendAdminMessage(
    workspaceId: string,
    conversationId: string,
    content: string,
  ) {
    const conv = await this.findConversation(conversationId, workspaceId);

    // เมื่อแอดมินคนจริงเข้ามาพิมพ์ตอบ ให้ปิด Auto-Pilot ห้องนี้เพื่อไม่ให้ AI ตอบแทรก
    if (conv.isAutoPilot) {
      await this.chatRepo.update(conversationId, { isAutoPilot: false });
    }

    const { message: adminMsg, updatedConversation } =
      await this.chatRepo.createMessage({
        conversationId,
        senderType: 'ADMIN',
        content,
      });

    // กระจายข้อความให้แอดมินคนอื่นในร้านเห็นทันที
    this.chatsGateway.emitNewMessage(workspaceId, {
      conversationId,
      message: adminMsg,
    });
    this.chatsGateway.emitConversationUpdated(workspaceId, updatedConversation);

    if (conv.channel.platform === 'LINE') {
      await this.sendToLinePlatform(
        conv.channel.accessToken,
        conv.customerExternalId,
        content, // ไม่ส่ง replyToken เพื่อให้ระบบใช้ pushMessage แทน
      );
    } else if (
      conv.channel.platform === 'FACEBOOK' ||
      conv.channel.platform === 'INSTAGRAM'
    ) {
      await this.sendToFacebookIgPlatform(
        conv.channel.accessToken,
        conv.customerExternalId,
        content,
      );
    }

    return adminMsg;
  }

  async toggleAutoPilot(
    workspaceId: string,
    conversationId: string,
    isAutoPilot: boolean,
  ) {
    await this.findConversation(conversationId, workspaceId);

    return this.chatRepo.update(conversationId, { isAutoPilot });
  }

  // แกนกลางประมวลผลข้อความลูกค้าเข้า + ดึงประวัติคุยต่อเนื่อง + AI ตอบกลับ
  async handleIncomingMessage(
    workspaceId: string,
    dto: SimulateIncomingChatDto,
    replyToken?: string,
  ) {
    const channel = await this.chatRepo.findChannelById(
      dto.channelId,
      workspaceId,
    );
    if (!channel) {
      throw new NotFoundException('ไม่พบ Channel นี้ในร้านค้าของคุณ');
    }

    const customerName =
      dto.customerName ||
      (channel.platform === 'LINE'
        ? await this.getLineCustomerName(
            channel.accessToken,
            dto.customerExternalId,
          )
        : undefined);

    const conversation = await this.chatRepo.findOrCreateConversation({
      channelId: channel.id,
      customerExternalId: dto.customerExternalId,
      customerName,
      defaultAutoPilot: channel.isAutoReply,
    });

    const creditCheck = await this.billingService.consumeWorkspaceCredit(
      workspaceId,
      1,
    );

    if (!creditCheck.allowed) {
      return this.processManualOnlyFallback({
        workspaceId,
        conversationId: conversation.id,
        customerText: dto.text,
        reason: creditCheck.reason,
      });
    }

    const history = await this.chatRepo.getRecentHistoryForAI(
      conversation.id,
      8,
    );
    
    const aiResult = await this.knowledgeService.askKnowledge(
      workspaceId,
      dto.text,
      history,
    );
    const aiReplyText = aiResult.answer || 'ขออภัยค่ะ แอดมินขอตรวจสอบข้อมูลสักครู่นะคะ';
    const canAutoPilot = conversation.isAutoPilot && creditCheck.allowAutoPilot;
    // แยกการทำงานตามโหมดของห้องแชท
    if (canAutoPilot) {
      return this.processAutoPilotReply({
        workspaceId,
        channel,
        conversationId: conversation.id,
        customerExternalId: dto.customerExternalId,
        customerText: dto.text,
        aiReplyText,
        sources: aiResult.sources,
        replyToken,
      });
    }

    return this.processCoPilotReply({
      workspaceId,
      conversationId: conversation.id,
      customerText: dto.text,
      aiReplyText,
      sources: aiResult.sources,
    });
  }

  private async processAutoPilotReply(params: AutoPilotReplyParams) {
    const { message: customerMsg, updatedConversation } =
      await this.chatRepo.createMessage({
        conversationId: params.conversationId,
        senderType: 'CUSTOMER',
        content: params.customerText,
      });

    this.chatsGateway.emitNewMessage(params.workspaceId, {
      conversationId: params.conversationId,
      message: customerMsg,
    });
    this.chatsGateway.emitConversationUpdated(
      params.workspaceId,
      updatedConversation,
    );

    const { message: aiMsg } = await this.chatRepo.createMessage({
      conversationId: params.conversationId,
      senderType: 'AI',
      content: params.aiReplyText,
    });

    this.chatsGateway.emitNewMessage(params.workspaceId, {
      conversationId: params.conversationId,
      message: aiMsg,
    });

    if (params.channel.platform === 'LINE') {
      await this.sendToLinePlatform(
        params.channel.accessToken,
        params.customerExternalId,
        params.aiReplyText,
        params.replyToken,
      );
    } else if (
      params.channel.platform === 'FACEBOOK' ||
      params.channel.platform === 'INSTAGRAM'
    ) {
      await this.sendToFacebookIgPlatform(
        params.channel.accessToken,
        params.customerExternalId,
        params.aiReplyText,
      );
    }

    return {
      mode: 'AUTO_PILOT',
      conversationId: params.conversationId,
      customerMessage: customerMsg,
      aiMessage: aiMsg,
      sources: params.sources,
    };
  }

  private async processCoPilotReply(params: CoPilotReplyParams) {
    const { message: customerMsg, updatedConversation } =
      await this.chatRepo.createMessage({
        conversationId: params.conversationId,
        senderType: 'CUSTOMER',
        content: params.customerText,
        aiSuggestedReply: params.aiReplyText,
      });

    this.chatsGateway.emitNewMessage(params.workspaceId, {
      conversationId: params.conversationId,
      message: customerMsg,
      suggestedReply: params.aiReplyText,
    });
    this.chatsGateway.emitConversationUpdated(
      params.workspaceId,
      updatedConversation,
    );

    return {
      mode: 'CO_PILOT',
      conversationId: params.conversationId,
      customerMessage: customerMsg,
      suggestedReply: params.aiReplyText,
      sources: params.sources,
    };
  }

  private async processManualOnlyFallback(params: {
    workspaceId: string;
    conversationId: string;
    customerText: string;
    reason?: string;
  }) {
    const { workspaceId, conversationId, customerText, reason } = params;

    const { message: customerMsg, updatedConversation } =
      await this.chatRepo.createMessage({
        conversationId,
        senderType: 'CUSTOMER',
        content: customerText,
      });

    this.chatsGateway.emitNewMessage(workspaceId, {
      conversationId,
      message: customerMsg,
    });
    this.chatsGateway.emitConversationUpdated(workspaceId, updatedConversation);

    return {
      mode: 'MANUAL_ONLY',
      reason,
      conversationId,
      customerMessage: customerMsg,
    };
  }
}
