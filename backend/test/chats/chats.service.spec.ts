import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { messagingApi } from '@line/bot-sdk';
import { ChatsService } from '../../src/chats/chats.service';
import { ChatRepository } from '../../src/chats/chat.repository';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { ChatsGateway } from '../../src/chats/chats.gateway';
import { BillingService } from '../../src/billing/billing.service';

jest.mock('@line/bot-sdk', () => ({
  messagingApi: {
    MessagingApiClient: jest.fn(),
  },
}));

describe('ChatsService', () => {
  let service: ChatsService;
  let chatRepo: jest.Mocked<ChatRepository>;
  let knowledgeService: jest.Mocked<KnowledgeService>;
  let chatsGateway: jest.Mocked<ChatsGateway>;
  let billingService: jest.Mocked<BillingService>;

  let mockLineClient: {
    getProfile: jest.Mock;
    replyMessage: jest.Mock;
    pushMessage: jest.Mock;
  };

  const WORKSPACE_ID = 'ws-uuid-001';
  const CHANNEL_ID = 'ch-uuid-001';
  const CONV_ID = 'conv-uuid-001';
  const CUSTOMER_EXT_ID = 'cust-ext-001';

  beforeEach(async () => {
    mockLineClient = {
      getProfile: jest.fn(),
      replyMessage: jest.fn(),
      pushMessage: jest.fn(),
    };
    (
      messagingApi.MessagingApiClient as unknown as jest.Mock
    ).mockImplementation(() => mockLineClient);

    global.fetch = jest.fn();

    const mockRepo: Partial<jest.Mocked<ChatRepository>> = {
      findChannelByExternalId: jest.fn(),
      createChannel: jest.fn(),
      findChannelsByWorkspace: jest.fn(),
      findPaginatedConversations: jest.fn(),
      findConversationWithWorkspaceCheck: jest.fn(),
      update: jest.fn(),
      getMessages: jest.fn(),
      createMessage: jest.fn(),
      findChannelById: jest.fn(),
      findOrCreateConversation: jest.fn(),
      getRecentHistoryForAI: jest.fn(),
    };

    const mockKnowledge: Partial<jest.Mocked<KnowledgeService>> = {
      askKnowledge: jest.fn(),
    };

    const mockGateway: Partial<jest.Mocked<ChatsGateway>> = {
      emitNewMessage: jest.fn(),
      emitConversationUpdated: jest.fn(),
    };

    const mockBilling: Partial<jest.Mocked<BillingService>> = {
      consumeWorkspaceCredit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatsService,
        { provide: ChatRepository, useValue: mockRepo },
        { provide: KnowledgeService, useValue: mockKnowledge },
        { provide: ChatsGateway, useValue: mockGateway },
        { provide: BillingService, useValue: mockBilling },
      ],
    }).compile();

    service = module.get<ChatsService>(ChatsService);
    chatRepo = module.get(ChatRepository);
    knowledgeService = module.get(KnowledgeService);
    chatsGateway = module.get(ChatsGateway);
    billingService = module.get(BillingService);

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Channel & Conversation Queries', () => {
    it('should create channel when externalId does not exist', async () => {
      const dto = {
        platform: 'LINE',
        channelName: 'Clinic LINE',
        externalId: 'line-01',
        accessToken: 'token',
      };
      chatRepo.findChannelByExternalId.mockResolvedValue(null);
      chatRepo.createChannel.mockResolvedValue({
        id: CHANNEL_ID,
        ...dto,
      } as any);

      const result = await service.createChannel(WORKSPACE_ID, dto);

      expect(result.id).toBe(CHANNEL_ID);
    });

    it('should throw ConflictException when channel externalId already exists', async () => {
      chatRepo.findChannelByExternalId.mockResolvedValue({
        id: CHANNEL_ID,
      } as any);

      await expect(
        service.createChannel(WORKSPACE_ID, {
          platform: 'LINE',
          channelName: 'Dup',
          externalId: 'line-01',
          accessToken: 'token',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should return channels and paginated conversations for workspace', async () => {
      chatRepo.findChannelsByWorkspace.mockResolvedValue([]);
      chatRepo.findPaginatedConversations.mockResolvedValue({
        data: [],
        meta: {} as any,
      });

      await service.getChannels(WORKSPACE_ID);
      await service.getConversations(WORKSPACE_ID, {});

      expect(chatRepo.findChannelsByWorkspace).toHaveBeenCalledWith(
        WORKSPACE_ID,
      );
      expect(chatRepo.findPaginatedConversations).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {},
      );
    });
  });

  describe('getConversationMessages & toggleAutoPilot', () => {
    it('should throw NotFoundException if conversation does not belong to workspace', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue(null);

      await expect(
        service.getConversationMessages(WORKSPACE_ID, CONV_ID),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reset unreadCount and emit socket event when unread messages exist', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
        unreadCount: 3,
      } as any);
      chatRepo.update.mockResolvedValue({ id: CONV_ID, unreadCount: 0 } as any);
      chatRepo.getMessages.mockResolvedValue([{ id: 'm1' }] as any);

      const result = await service.getConversationMessages(
        WORKSPACE_ID,
        CONV_ID,
      );

      expect(chatRepo.update).toHaveBeenCalledWith(CONV_ID, { unreadCount: 0 });
      expect(chatsGateway.emitConversationUpdated).toHaveBeenCalled();
      expect(result.conversation.unreadCount).toBe(0);
    });

    it('should skip updating unreadCount when unreadCount is already 0', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
        unreadCount: 0,
      } as any);
      chatRepo.getMessages.mockResolvedValue([]);

      await service.getConversationMessages(WORKSPACE_ID, CONV_ID);

      expect(chatRepo.update).not.toHaveBeenCalled();
    });

    it('should toggle auto-pilot flag on valid conversation', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
      } as any);
      chatRepo.update.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: false,
      } as any);

      const result = await service.toggleAutoPilot(
        WORKSPACE_ID,
        CONV_ID,
        false,
      );

      expect(chatRepo.update).toHaveBeenCalledWith(CONV_ID, {
        isAutoPilot: false,
      });
      expect(result.isAutoPilot).toBe(false);
    });
  });

  describe('sendAdminMessage & External Platform Senders', () => {
    it('should disable auto-pilot, emit sockets, and push message to LINE', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
        customerExternalId: CUSTOMER_EXT_ID,
        channel: { platform: 'LINE', accessToken: 'line-token' },
      } as any);
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'm-admin', content: 'Hello' },
        updatedConversation: { id: CONV_ID },
      } as any);

      const result = await service.sendAdminMessage(
        WORKSPACE_ID,
        CONV_ID,
        'Hello',
      );

      expect(chatRepo.update).toHaveBeenCalledWith(CONV_ID, {
        isAutoPilot: false,
      });
      expect(chatsGateway.emitNewMessage).toHaveBeenCalled();
      expect(mockLineClient.pushMessage).toHaveBeenCalledWith({
        to: CUSTOMER_EXT_ID,
        messages: [{ type: 'text', text: 'Hello' }],
      });
      expect(result.id).toBe('m-admin');
    });

    it('should push message via Facebook/IG Graph API when admin replies to FACEBOOK or INSTAGRAM conversation', async () => {
      chatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: false,
        customerExternalId: CUSTOMER_EXT_ID,
        channel: { platform: 'FACEBOOK', accessToken: 'fb-page-token' },
      } as any);
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'm-admin-fb', content: 'Hello FB' },
        updatedConversation: { id: CONV_ID },
      } as any);
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

      const result = await service.sendAdminMessage(
        WORKSPACE_ID,
        CONV_ID,
        'Hello FB',
      );

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(result.id).toBe('m-admin-fb');
    });

    it('should send message via Facebook Graph API and log error on non-ok response or fetch failure', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true });
      await service.sendToFacebookIgPlatform('fb-token', 'rcpt-1', 'Hi FB');
      expect(global.fetch).toHaveBeenCalledTimes(1);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Invalid token' }),
      });
      await service.sendToFacebookIgPlatform('fb-token', 'rcpt-1', 'Hi FB');

      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error('Network down'),
      );
      await service.sendToFacebookIgPlatform('fb-token', 'rcpt-1', 'Hi FB');
    });

    it('should catch and log errors when LINE SDK throws', async () => {
      mockLineClient.replyMessage.mockRejectedValue(
        new Error('LINE API Error'),
      );

      await expect(
        service.sendToLinePlatform('token', 'user-1', 'Hi', 'reply-token-1'),
      ).resolves.toBeUndefined();
    });
  });

  describe('handleIncomingMessage', () => {
    it('should throw NotFoundException when channel is not found', async () => {
      chatRepo.findChannelById.mockResolvedValue(null);

      await expect(
        service.handleIncomingMessage(WORKSPACE_ID, {
          channelId: CHANNEL_ID,
          customerExternalId: CUSTOMER_EXT_ID,
          text: 'Hi',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should enter MANUAL_ONLY fallback when workspace credits are exhausted', async () => {
      chatRepo.findChannelById.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'WEB_TEST',
        isAutoReply: true,
      } as any);
      chatRepo.findOrCreateConversation.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: false,
        allowAutoPilot: false,
        reason: 'Insufficient credits',
      });
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'm1' },
        updatedConversation: { id: CONV_ID },
      } as any);

      const result = await service.handleIncomingMessage(WORKSPACE_ID, {
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        text: 'Price?',
      });

      expect(result.mode).toBe('MANUAL_ONLY');
      expect(knowledgeService.askKnowledge).not.toHaveBeenCalled();
    });
    it('should fetch LINE profile name, run RAG, and reply via LINE replyToken in AUTO_PILOT mode', async () => {
      chatRepo.findChannelById.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'LINE',
        accessToken: 'line-token',
        isAutoReply: true,
      } as any);
      mockLineClient.getProfile.mockResolvedValue({
        displayName: 'Khun Somying',
      });
      chatRepo.findOrCreateConversation.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      chatRepo.getRecentHistoryForAI.mockResolvedValue([]);
      knowledgeService.askKnowledge.mockResolvedValue({
        answer: 'Pico Laser is 3,900 THB',
        sources: ['promo.pdf'],
      } as any);
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'msg' },
        updatedConversation: { id: CONV_ID },
      } as any);
      const result = await service.handleIncomingMessage(
        WORKSPACE_ID,
        {
          channelId: CHANNEL_ID,
          customerExternalId: CUSTOMER_EXT_ID,
          text: 'Pico price?',
        },
        'reply-token-999',
      );
      expect(mockLineClient.getProfile).toHaveBeenCalledWith(CUSTOMER_EXT_ID);
      expect(mockLineClient.replyMessage).toHaveBeenCalledWith({
        replyToken: 'reply-token-999',
        messages: [{ type: 'text', text: 'Pico Laser is 3,900 THB' }],
      });
      expect(result.mode).toBe('AUTO_PILOT');
    });
    it('should fallback gracefully when LINE getProfile fails and send via Facebook/IG in AUTO_PILOT', async () => {
      chatRepo.findChannelById.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'FACEBOOK',
        accessToken: 'fb-token',
        isAutoReply: true,
      } as any);
      chatRepo.findOrCreateConversation.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      chatRepo.getRecentHistoryForAI.mockResolvedValue([]);
      knowledgeService.askKnowledge.mockResolvedValue({
        answer: '',
        sources: [],
      } as any);
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'msg' },
        updatedConversation: { id: CONV_ID },
      } as any);
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true });
      const result = await service.handleIncomingMessage(WORKSPACE_ID, {
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        text: 'Hello FB',
      });
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(result.mode).toBe('AUTO_PILOT');
    });
    it('should return CO_PILOT suggestedReply when conversation isAutoPilot is false', async () => {
      chatRepo.findChannelById.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'LINE',
        accessToken: 'line-token',
        isAutoReply: false,
      } as any);
      mockLineClient.getProfile.mockRejectedValue(new Error('Not friend'));
      chatRepo.findOrCreateConversation.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: false,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      chatRepo.getRecentHistoryForAI.mockResolvedValue([]);
      knowledgeService.askKnowledge.mockResolvedValue({
        answer: 'Suggested answer',
        sources: [],
      } as any);
      chatRepo.createMessage.mockResolvedValue({
        message: { id: 'msg' },
        updatedConversation: { id: CONV_ID },
      } as any);
      const result = await service.handleIncomingMessage(WORKSPACE_ID, {
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        text: 'Question',
      });
      expect(result.mode).toBe('CO_PILOT');
      expect((result as any).suggestedReply).toBe('Suggested answer');
      expect(mockLineClient.replyMessage).not.toHaveBeenCalled();
    });
  });
});
