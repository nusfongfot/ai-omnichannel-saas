import {
  ConflictException,
  Injectable,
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

@Injectable()
export class ChatsService {
  constructor(
    private readonly chatRepo: ChatRepository,
    private readonly knowledgeService: KnowledgeService,
    private readonly chatsGateway: ChatsGateway,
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
  ) {
    const channel = await this.chatRepo.findChannelById(
      dto.channelId,
      workspaceId,
    );
    if (!channel) {
      throw new NotFoundException('ไม่พบ Channel นี้ในร้านค้าของคุณ');
    }

    const conversation = await this.chatRepo.findOrCreateConversation({
      channelId: channel.id,
      customerExternalId: dto.customerExternalId,
      customerName: dto.customerName,
      defaultAutoPilot: channel.isAutoReply,
    });

    // ดึงประวัติแชท 8 ข้อความล่าสุด (ก่อนบันทึกข้อความใหม่ เพื่อไม่ให้ซ้ำกับคำถามปัจจุบัน)
    const history = await this.chatRepo.getRecentHistoryForAI(
      conversation.id,
      8,
    );

    // ให้ KnowledgeService (RAG) คิดคำตอบโดยอ้างอิงเอกสาร PDF และประวัติแชท
    const aiResult = await this.knowledgeService.askKnowledge(
      workspaceId,
      dto.text,
      history,
    );

    const aiReplyText = aiResult.answer || 'ขออภัยค่ะ แอดมินขอตรวจสอบข้อมูลสักครู่นะคะ';

    // กรณีเปิด Auto-Pilot -> บันทึกข้อความลูกค้า และบันทึกคำตอบ AI ส่งออกทันที
    if (conversation.isAutoPilot) {
      const { message: customerMsg, updatedConversation } =
        await this.chatRepo.createMessage({
          conversationId: conversation.id,
          senderType: 'CUSTOMER',
          content: dto.text,
        });

      this.chatsGateway.emitNewMessage(workspaceId, {
        conversationId: conversation.id,
        message: customerMsg,
      });
      this.chatsGateway.emitConversationUpdated(
        workspaceId,
        updatedConversation,
      );

      const { message: aiMsg } = await this.chatRepo.createMessage({
        conversationId: conversation.id,
        senderType: 'AI',
        content: aiReplyText,
      });

      this.chatsGateway.emitNewMessage(workspaceId, {
        conversationId: conversation.id,
        message: aiMsg,
      });

      return {
        mode: 'AUTO_PILOT',
        conversationId: conversation.id,
        customerMessage: customerMsg,
        aiMessage: aiMsg,
        sources: aiResult.sources,
      };
    }

    // กรณีปิด Auto-Pilot (Co-Pilot Mode) -> เก็บคำตอบ AI ไว้ใน aiSuggestedReply รอแอดมินกดส่ง
    const { message: customerMsg, updatedConversation } =
      await this.chatRepo.createMessage({
        conversationId: conversation.id,
        senderType: 'CUSTOMER',
        content: dto.text,
        aiSuggestedReply: aiReplyText,
      });

    this.chatsGateway.emitNewMessage(workspaceId, {
      conversationId: conversation.id,
      message: customerMsg,
      suggestedReply: conversation.isAutoPilot ? '' : aiReplyText,
    });
    this.chatsGateway.emitConversationUpdated(workspaceId, updatedConversation);

    return {
      mode: 'CO_PILOT',
      conversationId: conversation.id,
      customerMessage: customerMsg,
      suggestedReply: aiReplyText,
      sources: aiResult.sources,
    };
  }
}
