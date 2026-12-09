import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { ChatsModule } from '../../src/chats/chats.module';
import { ChatRepository } from '../../src/chats/chat.repository';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { BillingService } from '../../src/billing/billing.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('ChatsModule (Integration Test)', () => {
  let app: INestApplication;
  let validAccessToken: string;

  const USER_ID = 'user-uuid-chat-001';
  const WORKSPACE_ID = 'ws-uuid-chat-001';
  const CHANNEL_ID = 'ch-uuid-chat-001';
  const CONV_ID = 'conv-uuid-chat-001';

  const mockPrismaService = {
    workspaceMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockChatRepo = {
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

  const mockKnowledgeService = {
    askKnowledge: jest.fn(),
  };

  const mockBillingService = {
    consumeWorkspaceCredit: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, ChatsModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(ChatRepository)
      .useValue(mockChatRepo)
      .overrideProvider(KnowledgeService)
      .useValue(mockKnowledgeService)
      .overrideProvider(BillingService)
      .useValue(mockBillingService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new TransformInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();

    const jwtService = moduleFixture.get<JwtService>(JwtService);
    validAccessToken = jwtService.sign({
      sub: USER_ID,
      email: 'admin@clinic.com',
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    const mockMembership = {
      userId: USER_ID,
      workspaceId: WORKSPACE_ID,
      role: 'OWNER',
    };
    mockPrismaService.workspaceMember.findUnique.mockResolvedValue(
      mockMembership,
    );
    mockPrismaService.workspaceMember.findFirst.mockResolvedValue(
      mockMembership,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Security & Guards', () => {
    it('should return 401 Unauthorized when JWT token is missing', async () => {
      await request(app.getHttpServer())
        .get('/chats/channels')
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(401);
    });

    it('should return 400 or 403 when x-workspace-id header is missing or user is not a member', async () => {
      mockPrismaService.workspaceMember.findUnique.mockResolvedValue(null);
      mockPrismaService.workspaceMember.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/chats/channels')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', 'unauthorized-ws-id');

      expect([400, 403]).toContain(response.status);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Channels Endpoints (/chats/channels)', () => {
    it('should create a new channel and return 201 Created', async () => {
      const dto = {
        platform: 'WEB_TEST',
        channelName: 'Web Simulator',
        externalId: 'web-sim-01',
        accessToken: 'dummy-token',
        isAutoReply: true,
      };
      mockChatRepo.findChannelByExternalId.mockResolvedValue(null);
      mockChatRepo.createChannel.mockResolvedValue({ id: CHANNEL_ID, ...dto });

      const response = await request(app.getHttpServer())
        .post('/chats/channels')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send(dto)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(CHANNEL_ID);
    });

    it('should return 409 Conflict when creating a duplicate channel externalId', async () => {
      mockChatRepo.findChannelByExternalId.mockResolvedValue({
        id: CHANNEL_ID,
      });

      const response = await request(app.getHttpServer())
        .post('/chats/channels')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({
          platform: 'WEB_TEST',
          channelName: 'Duplicate Channel',
          externalId: 'web-sim-01',
          accessToken: 'dummy-token',
        })
        .expect(409);

      expect(response.body.success).toBe(false);
    });

    it('should return 400 Bad Request when platform enum is invalid', async () => {
      const response = await request(app.getHttpServer())
        .post('/chats/channels')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({
          platform: 'TIKTOK_INVALID',
          channelName: 'Invalid',
          externalId: '123',
          accessToken: 'token',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('Conversations & Admin Messages (/chats/conversations)', () => {
    it('should fetch paginated conversations list', async () => {
      mockChatRepo.findPaginatedConversations.mockResolvedValue({
        items: [{ id: CONV_ID, customerName: 'Khun Somying' }],
        meta: {
          totalItems: 1,
          itemCount: 1,
          itemsPerPage: 10,
          totalPages: 1,
          currentPage: 1,
        },
      });

      const response = await request(app.getHttpServer())
        .get('/chats/conversations')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.items).toHaveLength(1);
    });

    it('should allow admin to send message and disable auto-pilot (Human Handover)', async () => {
      mockChatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
        customerExternalId: 'cust-01',
        channel: { platform: 'WEB_TEST', accessToken: 'token' },
      });
      mockChatRepo.createMessage.mockResolvedValue({
        message: {
          id: 'msg-admin-1',
          senderType: 'ADMIN',
          content: 'Admin here',
        },
        updatedConversation: {
          id: CONV_ID,
          isAutoPilot: false,
          unreadCount: 0,
        },
      });

      const response = await request(app.getHttpServer())
        .post(`/chats/conversations/${CONV_ID}/messages`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ content: 'Admin here' })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.senderType).toBe('ADMIN');
      expect(mockChatRepo.update).toHaveBeenCalledWith(CONV_ID, {
        isAutoPilot: false,
      });
    });

    it('should toggle auto-pilot status via PATCH endpoint', async () => {
      mockChatRepo.findConversationWithWorkspaceCheck.mockResolvedValue({
        id: CONV_ID,
      });
      mockChatRepo.update.mockResolvedValue({ id: CONV_ID, isAutoPilot: true });

      const response = await request(app.getHttpServer())
        .patch(`/chats/conversations/${CONV_ID}/auto-pilot`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ isAutoPilot: true })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isAutoPilot).toBe(true);
    });
  });

  describe('AI Chat Simulator (/chats/simulate)', () => {
    it('should process incoming chat in AUTO_PILOT mode and return AI reply', async () => {
      mockChatRepo.findChannelById.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'WEB_TEST',
        isAutoReply: true,
      });
      mockChatRepo.findOrCreateConversation.mockResolvedValue({
        id: CONV_ID,
        isAutoPilot: true,
      });
      mockBillingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      mockChatRepo.getRecentHistoryForAI.mockResolvedValue([]);
      mockKnowledgeService.askKnowledge.mockResolvedValue({
        answer: 'Pico Laser costs 3,900 THB.',
        sources: ['clinic-menu.pdf'],
      });
      mockChatRepo.createMessage
        .mockResolvedValueOnce({
          message: {
            id: 'msg-cust',
            senderType: 'CUSTOMER',
            content: 'Price?',
          },
          updatedConversation: { id: CONV_ID },
        })
        .mockResolvedValueOnce({
          message: {
            id: 'msg-ai',
            senderType: 'AI',
            content: 'Pico Laser costs 3,900 THB.',
          },
          updatedConversation: { id: CONV_ID },
        });

      const response = await request(app.getHttpServer())
        .post('/chats/simulate')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({
          channelId: CHANNEL_ID,
          customerExternalId: 'cust-01',
          customerName: 'Khun Somying',
          text: 'Price?',
        })
        .expect(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.mode).toBe('AUTO_PILOT');
      expect(response.body.data.aiMessage.content).toBe(
        'Pico Laser costs 3,900 THB.',
      );
    });
  });
});
