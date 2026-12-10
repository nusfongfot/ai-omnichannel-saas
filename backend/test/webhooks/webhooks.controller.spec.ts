import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { WebhooksController } from '../../src/webhooks/webhooks.controller';
import { WebhooksService } from '../../src/webhooks/webhooks.service';

describe('WebhooksController', () => {
  let controller: WebhooksController;
  let webhooksService: jest.Mocked<WebhooksService>;
  const ORIGINAL_ENV = process.env;

  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };

    const mockService: Partial<jest.Mocked<WebhooksService>> = {
      handleLineWebhook: jest.fn(),
      handleFacebookWebhook: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [WebhooksController],
      providers: [{ provide: WebhooksService, useValue: mockService }],
    }).compile();

    controller = module.get<WebhooksController>(WebhooksController);
    webhooksService = module.get(WebhooksService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('receiveLineWebhook', () => {
    it('should forward channelId, signature, rawBody, and body to webhooksService', async () => {
      const rawBody = Buffer.from('{"events":[]}');
      const mockReq: any = { rawBody };
      const body = { destination: 'dest', events: [] };
      webhooksService.handleLineWebhook.mockResolvedValue({ received: true });

      const result = await controller.receiveLineWebhook(
        'ch-uuid-001',
        'line-sig-xyz',
        mockReq,
        body,
      );

      expect(webhooksService.handleLineWebhook).toHaveBeenCalledWith(
        'ch-uuid-001',
        'line-sig-xyz',
        rawBody,
        body,
      );
      expect(result).toEqual({ received: true });
    });
  });

  describe('verifyFacebookWebhook', () => {
    const createMockResponse = () => {
      const res: Partial<Response> = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
      };
      return res as Response;
    };

    it('should respond with 200 OK and raw challenge when verify_token matches FACEBOOK_VERIFY_TOKEN env', () => {
      process.env.FACEBOOK_VERIFY_TOKEN = 'custom-fb-verify-token';
      const mockRes = createMockResponse();

      controller.verifyFacebookWebhook(
        'subscribe',
        'custom-fb-verify-token',
        'challenge-987654',
        mockRes,
      );

      expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(mockRes.send).toHaveBeenCalledWith('challenge-987654');
    });

    it('should fallback to default verify token when FACEBOOK_VERIFY_TOKEN env is unset', () => {
      delete process.env.FACEBOOK_VERIFY_TOKEN;
      const mockRes = createMockResponse();

      controller.verifyFacebookWebhook(
        'subscribe',
        'my-saas-fb-verify-2026',
        'challenge-111222',
        mockRes,
      );

      expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(mockRes.send).toHaveBeenCalledWith('challenge-111222');
    });

    it('should throw BadRequestException when mode or verify_token is invalid', () => {
      process.env.FACEBOOK_VERIFY_TOKEN = 'secret-token';
      const mockRes = createMockResponse();

      expect(() =>
        controller.verifyFacebookWebhook(
          'subscribe',
          'wrong-token',
          'challenge-123',
          mockRes,
        ),
      ).toThrow(BadRequestException);

      expect(() =>
        controller.verifyFacebookWebhook(
          'unsubscribe',
          'secret-token',
          'challenge-123',
          mockRes,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('receiveFacebookWebhook', () => {
    it('should forward payload to webhooksService.handleFacebookWebhook', async () => {
      const payload = { object: 'page', entry: [] };
      webhooksService.handleFacebookWebhook.mockResolvedValue({
        received: true,
      });

      const result = await controller.receiveFacebookWebhook(payload);

      expect(webhooksService.handleFacebookWebhook).toHaveBeenCalledWith(
        payload,
      );
      expect(result).toEqual({ received: true });
    });
  });
});
