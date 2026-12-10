import { Test, TestingModule } from '@nestjs/testing';
import {
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { validateSignature } from '@line/bot-sdk';
import { WebhooksService } from '../../src/webhooks/webhooks.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { ChatsService } from '../../src/chats/chats.service';

jest.mock('@line/bot-sdk', () => ({
  validateSignature: jest.fn(),
}));

describe('WebhooksService', () => {
  let service: WebhooksService;
  let prisma: {
    channel: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
    };
  };
  let chatsService: jest.Mocked<ChatsService>;

  const CHANNEL_ID = 'ch-uuid-001';
  const WORKSPACE_ID = 'ws-uuid-001';

  beforeEach(async () => {
    prisma = {
      channel: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    const mockChatsService: Partial<jest.Mocked<ChatsService>> = {
      handleIncomingMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhooksService,
        { provide: PrismaService, useValue: prisma },
        { provide: ChatsService, useValue: mockChatsService },
      ],
    }).compile();

    service = module.get<WebhooksService>(WebhooksService);
    chatsService = module.get(ChatsService);

    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('handleLineWebhook', () => {
    const rawBody = Buffer.from('{"events":[]}');

    it('should throw NotFoundException when channel does not exist or platform is not LINE', async () => {
      prisma.channel.findUnique.mockResolvedValue(null);
      await expect(
        service.handleLineWebhook(CHANNEL_ID, 'sig', rawBody, {
          destination: 'dest',
          events: [],
        }),
      ).rejects.toThrow(NotFoundException);

      prisma.channel.findUnique.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'FACEBOOK',
      });
      await expect(
        service.handleLineWebhook(CHANNEL_ID, 'sig', rawBody, {
          destination: 'dest',
          events: [],
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw UnauthorizedException when LINE signature validation fails', async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'LINE',
        webhookSecret: 'line-secret-123',
      });
      (validateSignature as jest.Mock).mockReturnValue(false);

      await expect(
        service.handleLineWebhook(CHANNEL_ID, 'invalid-sig', rawBody, {
          destination: 'dest',
          events: [],
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(validateSignature).toHaveBeenCalledWith(
        rawBody.toString('utf8'),
        'line-secret-123',
        'invalid-sig',
      );
      expect(chatsService.handleIncomingMessage).not.toHaveBeenCalled();
    });

    it('should handle missing signature header safely when webhookSecret is configured', async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: CHANNEL_ID,
        platform: 'LINE',
        webhookSecret: 'line-secret-123',
      });
      (validateSignature as jest.Mock).mockReturnValue(false);

      await expect(
        service.handleLineWebhook(CHANNEL_ID, undefined as any, rawBody, {
          destination: 'dest',
          events: [],
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(validateSignature).toHaveBeenCalledWith(
        rawBody.toString('utf8'),
        'line-secret-123',
        '',
      );
    });

    it('should process valid text message events from LINE users and forward replyToken', async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
        platform: 'LINE',
        webhookSecret: 'line-secret-123',
      });
      (validateSignature as jest.Mock).mockReturnValue(true);

      const callbackBody: any = {
        destination: 'dest',
        events: [
          {
            type: 'message',
            replyToken: 'reply-token-abc',
            source: { type: 'user', userId: 'U1234567890' },
            message: { type: 'text', id: 'm1', text: 'สวัสดีค่ะ สนใจโปรโมชั่น' },
          },
          {
            type: 'message',
            replyToken: 'reply-token-xyz',
            source: { type: 'user', userId: 'U1234567890' },
            message: { type: 'sticker', id: 'm2' },
          },
          {
            // Follow event should be ignored
            type: 'follow',
            replyToken: 'reply-token-follow',
            source: { type: 'user', userId: 'U1234567890' },
          },
        ],
      };

      const result = await service.handleLineWebhook(
        CHANNEL_ID,
        'valid-sig',
        rawBody,
        callbackBody,
      );

      expect(chatsService.handleIncomingMessage).toHaveBeenCalledTimes(1);
      expect(chatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: CHANNEL_ID,
          customerExternalId: 'U1234567890',
          text: 'สวัสดีค่ะ สนใจโปรโมชั่น',
        },
        'reply-token-abc',
      );
      expect(result).toEqual({ received: true });
    });

    it('should skip signature check when webhookSecret is not set and handle undefined events array', async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
        platform: 'LINE',
        webhookSecret: null,
      });

      const result = await service.handleLineWebhook(
        CHANNEL_ID,
        '',
        rawBody,
        {} as any,
      );

      expect(validateSignature).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true });
    });
  });

  describe('handleFacebookWebhook', () => {
    it('should return received: false when body.object is neither page nor instagram', async () => {
      const result = await service.handleFacebookWebhook({ object: 'user' });

      expect(result).toEqual({ received: false });
      expect(prisma.channel.findFirst).not.toHaveBeenCalled();
    });

    it('should process Facebook Page text messages and ignore echo messages', async () => {
      prisma.channel.findFirst.mockResolvedValue({
        id: CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
        platform: 'FACEBOOK',
        externalId: 'page-123',
      });

      const payload = {
        object: 'page',
        entry: [
          {
            id: 'page-123',
            messaging: [
              {
                sender: { id: 'fb-user-999' },
                message: { text: 'ราคาเท่าไหร่ครับ' },
              },
              {
                // Bot echo message should be ignored
                sender: { id: 'page-123' },
                message: { text: 'ราคา 3,900 บาทครับ', is_echo: true },
              },
            ],
          },
        ],
      };

      const result = await service.handleFacebookWebhook(payload);

      expect(prisma.channel.findFirst).toHaveBeenCalledWith({
        where: { platform: 'FACEBOOK', externalId: 'page-123' },
      });
      expect(chatsService.handleIncomingMessage).toHaveBeenCalledTimes(1);
      expect(chatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: CHANNEL_ID,
          customerExternalId: 'fb-user-999',
          text: 'ราคาเท่าไหร่ครับ',
        },
      );
      expect(result).toEqual({ received: true });
    });

    it('should map instagram object to INSTAGRAM platform and skip unknown accounts gracefully', async () => {
      prisma.channel.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'ig-ch-1',
          workspaceId: WORKSPACE_ID,
          platform: 'INSTAGRAM',
          externalId: 'ig-biz-002',
        });

      const payload = {
        object: 'instagram',
        entry: [
          {
            id: 'unknown-ig-001',
            messaging: [
              { sender: { id: 'ig-u1' }, message: { text: 'Hello' } },
            ],
          },
          {
            id: 'ig-biz-002',
            messaging: [
              { sender: { id: 'ig-u2' }, message: { text: 'จองคิวค่ะ' } },
            ],
          },
        ],
      };

      const result = await service.handleFacebookWebhook(payload);

      expect(prisma.channel.findFirst).toHaveBeenNthCalledWith(1, {
        where: { platform: 'INSTAGRAM', externalId: 'unknown-ig-001' },
      });
      expect(prisma.channel.findFirst).toHaveBeenNthCalledWith(2, {
        where: { platform: 'INSTAGRAM', externalId: 'ig-biz-002' },
      });
      expect(chatsService.handleIncomingMessage).toHaveBeenCalledTimes(1);
      expect(chatsService.handleIncomingMessage).toHaveBeenCalledWith(
        WORKSPACE_ID,
        {
          channelId: 'ig-ch-1',
          customerExternalId: 'ig-u2',
          text: 'จองคิวค่ะ',
        },
      );
      expect(result).toEqual({ received: true });
    });

    it('should handle missing entry or messaging arrays safely', async () => {
      prisma.channel.findFirst.mockResolvedValue({
        id: CHANNEL_ID,
        workspaceId: WORKSPACE_ID,
      });

      const result = await service.handleFacebookWebhook({
        object: 'page',
        entry: [{ id: 'page-123' }],
      });

      expect(chatsService.handleIncomingMessage).not.toHaveBeenCalled();
      expect(result).toEqual({ received: true });
    });
  });
});
