import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { WebhooksModule } from '../../src/webhooks/webhooks.module';
import { ChatsService } from '../../src/chats/chats.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('WebhooksModule (Integration Test)', () => {
  let app: INestApplication;

  const LINE_CHANNEL_ID = 'ch-uuid-line-001';
  const LINE_SECRET = 'test-line-channel-secret-2026';
  const WORKSPACE_ID = 'ws-uuid-webhook-001';
  const FB_VERIFY_TOKEN = 'test-fb-verify-token-2026';

  const mockPrismaService = {
    channel: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockChatsService = {
    handleIncomingMessage: jest.fn(),
  };

  const signLinePayload = (payload: object, secret: string): string => {
    const raw = JSON.stringify(payload);
    return createHmac('sha256', secret).update(raw).digest('base64');
  };

  beforeAll(async () => {
    process.env.FACEBOOK_VERIFY_TOKEN = FB_VERIFY_TOKEN;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, WebhooksModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(ChatsService)
      .useValue(mockChatsService)
      .compile();

    // เปิดใช้งาน rawBody: true เหมือนใน main.ts เพื่อให้ตรวจสอบ x-line-signature ได้จริง
    app = moduleFixture.createNestApplication({ rawBody: true });
    app.useGlobalInterceptors(new TransformInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());

    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /webhooks/line/:channelId', () => {
    const validLineBody = {
      destination: 'Udeadbeefdeadbeef',
      events: [
        {
          type: 'message',
          replyToken: 'line-reply-token-999',
          source: { type: 'user', userId: 'U-customer-001' },
          message: {
            type: 'text',
            id: 'msg-101',
            text: 'สอบถามราคา Pico Laser ค่ะ',
          },
        },
      ],
    };

    it('should return 404 Not Found when LINE channel does not exist', async () => {
      mockPrismaService.channel.findUnique.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .post('/webhooks/line/non-existent-channel')
        .send(validLineBody)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(mockChatsService.handleIncomingMessage).not.toHaveBeenCalled();
    });

    it('should return 401 Unauthorized when x-line-signature is invalid', async () => {
      mockPrismaService.channel.findUnique.mockResolvedValue({
        id: LINE_CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
        platform: 'LINE',
        webhookSecret: LINE_SECRET,
      });

      const response = await request(app.getHttpServer())
        .post(`/webhooks/line/${LINE_CHANNEL_ID}`)
        .set('x-line-signature', 'invalid-forged-signature')
        .send(validLineBody)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(mockChatsService.handleIncomingMessage).not.toHaveBeenCalled();
    });

    it('should verify authentic HMAC signature, process message, and return 200 OK', async () => {
      mockPrismaService.channel.findUnique.mockResolvedValue({
        id: LINE_CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
        platform: 'LINE',
        webhookSecret: LINE_SECRET,
      });
      mockChatsService.handleIncomingMessage.mockResolvedValue({
        mode: 'AUTO_PILOT',
      });

      const signature = signLinePayload(validLineBody, LINE_SECRET);

      const response = await request(app.getHttpServer())
        .post(`/webhooks/line/${LINE_CHANNEL_ID}`)
        .set('x-line-signature', signature)
        .send(validLineBody)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({ received: true });
      expect(mockChatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: LINE_CHANNEL_ID,
          customerExternalId: 'U-customer-001',
          text: 'สอบถามราคา Pico Laser ค่ะ',
        },
        'line-reply-token-999',
      );
    });
  });

  describe('GET /webhooks/facebook (Meta Verification)', () => {
    it('should return raw hub.challenge with 200 OK when verify_token matches', async () => {
      const response = await request(app.getHttpServer())
        .get('/webhooks/facebook')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': FB_VERIFY_TOKEN,
          'hub.challenge': 'challenge-code-778899',
        })
        .expect(200);

      expect(response.text).toBe('challenge-code-778899');
    });

    it('should return 400 Bad Request when verify_token is incorrect', async () => {
      const response = await request(app.getHttpServer())
        .get('/webhooks/facebook')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': 'wrong-verify-token',
          'hub.challenge': 'challenge-code-778899',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /webhooks/facebook (Messenger & Instagram)', () => {
    it('should process incoming Facebook Page message and return 200 OK', async () => {
      mockPrismaService.channel.findFirst.mockResolvedValue({
        id: 'ch-fb-001',
        workspaceId: WORKSPACE_ID,
        platform: 'FACEBOOK',
        externalId: 'fb-page-150602555',
      });

      const fbPayload = {
        object: 'page',
        entry: [
          {
            id: 'fb-page-150602555',
            messaging: [
              {
                sender: { id: 'psid-customer-888' },
                message: { text: 'คลินิกเปิดกี่โมงครับ' },
              },
            ],
          },
        ],
      };

      const response = await request(app.getHttpServer())
        .post('/webhooks/facebook')
        .send(fbPayload)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({ received: true });
      expect(mockChatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: 'ch-fb-001',
          customerExternalId: 'psid-customer-888',
          text: 'คลินิกเปิดกี่โมงครับ',
        },
      );
    });

    it('should process incoming Instagram Direct message and return 200 OK', async () => {
      mockPrismaService.channel.findFirst.mockResolvedValue({
        id: 'ch-ig-001',
        workspaceId: WORKSPACE_ID,
        platform: 'INSTAGRAM',
        externalId: 'ig-account-999',
      });

      const igPayload = {
        object: 'instagram',
        entry: [
          {
            id: 'ig-account-999',
            messaging: [
              {
                sender: { id: 'igsid-customer-777' },
                message: { text: 'สนใจจองคิวทำหน้าค่ะ' },
              },
            ],
          },
        ],
      };

      const response = await request(app.getHttpServer())
        .post('/webhooks/facebook')
        .send(igPayload)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockChatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: 'ch-ig-001',
          customerExternalId: 'igsid-customer-777',
          text: 'สนใจจองคิวทำหน้าค่ะ',
        },
      );
    });
  });
});
