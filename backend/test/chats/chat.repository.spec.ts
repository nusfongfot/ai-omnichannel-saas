import { Test, TestingModule } from '@nestjs/testing';
import { ChatRepository } from '../../src/chats/chat.repository';
import { PrismaService } from '../../src/prisma/prisma.service';
import { QueryConversationDto } from '../../src/chats/dto/chat.dto';

describe('ChatRepository', () => {
  let repository: ChatRepository;
  let prisma: {
    channel: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    conversation: {
      findUnique: jest.Mock;
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    message: {
      create: jest.Mock;
      findMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const WORKSPACE_ID = 'ws-uuid-001';
  const CHANNEL_ID = 'ch-uuid-001';
  const CONV_ID = 'conv-uuid-001';
  const CUSTOMER_EXT_ID = 'line-user-123';

  beforeEach(async () => {
    prisma = {
      channel: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      conversation: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      message: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn((promises) => Promise.all(promises)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ChatRepository, { provide: PrismaService, useValue: prisma }],
    }).compile();

    repository = module.get<ChatRepository>(ChatRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('Channel operations', () => {
    it('should create a new channel', async () => {
      const payload = {
        workspaceId: WORKSPACE_ID,
        platform: 'LINE',
        channelName: 'Main Clinic LINE',
        externalId: '2006123456',
        accessToken: 'token-123',
        isAutoReply: true,
      };
      prisma.channel.create.mockResolvedValue({ id: CHANNEL_ID, ...payload });

      const result = await repository.createChannel(payload);

      expect(prisma.channel.create).toHaveBeenCalledWith({ data: payload });
      expect(result.id).toBe(CHANNEL_ID);
    });

    it('should find channels by workspace ordered by createdAt desc', async () => {
      prisma.channel.findMany.mockResolvedValue([{ id: CHANNEL_ID }]);

      const result = await repository.findChannelsByWorkspace(WORKSPACE_ID);

      expect(prisma.channel.findMany).toHaveBeenCalledWith({
        where: { workspaceId: WORKSPACE_ID },
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toHaveLength(1);
    });

    it('should find channel by platform and externalId', async () => {
      prisma.channel.findFirst.mockResolvedValue({ id: CHANNEL_ID });

      const result = await repository.findChannelByExternalId(
        'LINE',
        '2006123456',
      );

      expect(prisma.channel.findFirst).toHaveBeenCalledWith({
        where: { platform: 'LINE', externalId: '2006123456' },
      });
      expect(result?.id).toBe(CHANNEL_ID);
    });

    it('should find channel by id scoped to workspaceId', async () => {
      prisma.channel.findFirst.mockResolvedValue({ id: CHANNEL_ID });

      const result = await repository.findChannelById(CHANNEL_ID, WORKSPACE_ID);

      expect(prisma.channel.findFirst).toHaveBeenCalledWith({
        where: { id: CHANNEL_ID, workspaceId: WORKSPACE_ID },
      });
      expect(result?.id).toBe(CHANNEL_ID);
    });
  });

  describe('findPaginatedConversations', () => {
    it('should paginate conversations without status filter and remap createdAt sortBy to updatedAt', async () => {
      const paginateSpy = jest
        .spyOn(repository, 'paginate')
        .mockResolvedValue({ data: [], meta: {} as any });

      const query: QueryConversationDto = {
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
      };
      await repository.findPaginatedConversations(WORKSPACE_ID, query);

      expect(query.sortBy).toBe('updatedAt');
      expect(paginateSpy).toHaveBeenCalledWith(query, {
        baseWhere: { channel: { workspaceId: WORKSPACE_ID } },
        searchFields: ['customerName', 'customerExternalId'],
        include: {
          channel: { select: { platform: true, channelName: true } },
          messages: { take: 1, orderBy: { createdAt: 'desc' } },
        },
      });
    });

    it('should apply status filter when provided in query', async () => {
      const paginateSpy = jest
        .spyOn(repository, 'paginate')
        .mockResolvedValue({ data: [], meta: {} as any });

      const query: QueryConversationDto = {
        page: 1,
        limit: 10,
        status: 'OPEN',
        sortBy: 'updatedAt',
      };
      await repository.findPaginatedConversations(WORKSPACE_ID, query);

      expect(paginateSpy).toHaveBeenCalledWith(
        query,
        expect.objectContaining({
          baseWhere: { channel: { workspaceId: WORKSPACE_ID }, status: 'OPEN' },
        }),
      );
    });
  });

  describe('findOrCreateConversation', () => {
    it('should return existing conversation if found by composite key', async () => {
      const existing = { id: CONV_ID, customerName: 'Somying' };
      prisma.conversation.findUnique.mockResolvedValue(existing);

      const result = await repository.findOrCreateConversation({
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        customerName: 'Somying',
        defaultAutoPilot: true,
      });

      expect(prisma.conversation.create).not.toHaveBeenCalled();
      expect(result).toEqual(existing);
    });

    it('should create new conversation with provided customerName when not found', async () => {
      prisma.conversation.findUnique.mockResolvedValue(null);
      prisma.conversation.create.mockResolvedValue({
        id: CONV_ID,
        customerName: 'Somchai',
      });

      const result = await repository.findOrCreateConversation({
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        customerName: 'Somchai',
        defaultAutoPilot: true,
      });

      expect(prisma.conversation.create).toHaveBeenCalledWith({
        data: {
          channelId: CHANNEL_ID,
          customerExternalId: CUSTOMER_EXT_ID,
          customerName: 'Somchai',
          isAutoPilot: true,
        },
      });
      expect(result.customerName).toBe('Somchai');
    });

    it('should fallback customerName to default Thai label when omitted', async () => {
      prisma.conversation.findUnique.mockResolvedValue(null);
      prisma.conversation.create.mockResolvedValue({ id: CONV_ID });

      await repository.findOrCreateConversation({
        channelId: CHANNEL_ID,
        customerExternalId: CUSTOMER_EXT_ID,
        defaultAutoPilot: false,
      });

      expect(prisma.conversation.create).toHaveBeenCalledWith({
        data: {
          channelId: CHANNEL_ID,
          customerExternalId: CUSTOMER_EXT_ID,
          customerName: 'ลูกค้าทั่วไป',
          isAutoPilot: false,
        },
      });
    });
  });

  describe('findConversationWithWorkspaceCheck', () => {
    it('should query conversation scoped to workspaceId with channel included', async () => {
      prisma.conversation.findFirst.mockResolvedValue({ id: CONV_ID });

      const result = await repository.findConversationWithWorkspaceCheck(
        CONV_ID,
        WORKSPACE_ID,
      );

      expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
        where: { id: CONV_ID, channel: { workspaceId: WORKSPACE_ID } },
        include: { channel: true },
      });
      expect(result?.id).toBe(CONV_ID);
    });
  });

  describe('createMessage', () => {
    it('should increment unreadCount when senderType is CUSTOMER', async () => {
      const msgData = {
        conversationId: CONV_ID,
        senderType: 'CUSTOMER' as const,
        content: 'Hello',
      };
      prisma.message.create.mockResolvedValue({ id: 'msg-1', ...msgData });
      prisma.conversation.update.mockResolvedValue({
        id: CONV_ID,
        unreadCount: 1,
      });

      const result = await repository.createMessage(msgData);

      expect(prisma.conversation.update).toHaveBeenCalledWith({
        where: { id: CONV_ID },
        data: {
          updatedAt: expect.any(Date),
          unreadCount: { increment: 1 },
        },
      });
      expect(result.updatedConversation.unreadCount).toBe(1);
    });

    it('should reset unreadCount to 0 when senderType is ADMIN', async () => {
      const msgData = {
        conversationId: CONV_ID,
        senderType: 'ADMIN' as const,
        content: 'Hi there',
      };
      prisma.message.create.mockResolvedValue({ id: 'msg-2', ...msgData });
      prisma.conversation.update.mockResolvedValue({
        id: CONV_ID,
        unreadCount: 0,
      });

      await repository.createMessage(msgData);

      expect(prisma.conversation.update).toHaveBeenCalledWith({
        where: { id: CONV_ID },
        data: {
          updatedAt: expect.any(Date),
          unreadCount: 0,
        },
      });
    });

    it('should leave unreadCount undefined when senderType is AI', async () => {
      const msgData = {
        conversationId: CONV_ID,
        senderType: 'AI' as const,
        content: 'AI response',
      };
      prisma.message.create.mockResolvedValue({ id: 'msg-3', ...msgData });
      prisma.conversation.update.mockResolvedValue({ id: CONV_ID });

      await repository.createMessage(msgData);

      expect(prisma.conversation.update).toHaveBeenCalledWith({
        where: { id: CONV_ID },
        data: {
          updatedAt: expect.any(Date),
          unreadCount: undefined,
        },
      });
    });
  });

  describe('getMessages & getRecentHistoryForAI', () => {
    it('should fetch messages in ascending chronological order', async () => {
      prisma.message.findMany.mockResolvedValue([{ id: 'msg-1' }]);
      const result = await repository.getMessages(CONV_ID, 20);
      expect(prisma.message.findMany).toHaveBeenCalledWith({
        where: { conversationId: CONV_ID },
        orderBy: { createdAt: 'asc' },
        take: 20,
      });
      expect(result).toHaveLength(1);
    });
    it('should use default limit 50 for getMessages when limit is omitted', async () => {
      prisma.message.findMany.mockResolvedValue([]);
      await repository.getMessages(CONV_ID);
      expect(prisma.message.findMany).toHaveBeenCalledWith({
        where: { conversationId: CONV_ID },
        orderBy: { createdAt: 'asc' },
        take: 50,
      });
    });
    it('should fetch recent messages in desc order, reverse to chronological order, and map roles', async () => {
      prisma.message.findMany.mockResolvedValue([
        { senderType: 'AI', content: 'Second' },
        { senderType: 'CUSTOMER', content: 'First' },
      ]);
      const result = await repository.getRecentHistoryForAI(CONV_ID);
      expect(prisma.message.findMany).toHaveBeenCalledWith({
        where: { conversationId: CONV_ID },
        orderBy: { createdAt: 'desc' },
        take: 8,
      });
      expect(result).toEqual([
        { role: 'CUSTOMER', content: 'First' },
        { role: 'AI', content: 'Second' },
      ]);
    });
  });
});
