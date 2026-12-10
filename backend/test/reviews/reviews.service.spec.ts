import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { ReviewsService } from '../../src/reviews/reviews.service';
import { ReviewRepository } from '../../src/reviews/review.repository';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { BillingService } from '../../src/billing/billing.service';

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn(),
  Type: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    ARRAY: 'ARRAY',
  },
}));

describe('ReviewsService', () => {
  let service: ReviewsService;
  let reviewRepo: jest.Mocked<ReviewRepository>;
  let workspacesService: jest.Mocked<WorkspacesService>;
  let billingService: jest.Mocked<BillingService>;
  let mockGenerateContent: jest.Mock;

  const WORKSPACE_ID = 'ws-uuid-001';
  const REVIEW_ID = 'rev-uuid-001';

  const mockWorkspace = {
    id: WORKSPACE_ID,
    name: 'Aura Beauty Clinic',
    tonePrompt: 'Polite and warm',
    guardrailRules: 'Never promise medical outcomes',
  };

  const mockGeminiAnalysis = {
    sentiment: 'POSITIVE',
    tags: ['บริการดี', 'ประทับใจ'],
    draftReplies: {
      formal: 'ขอบพระคุณมากครับ',
      friendly: 'ขอบคุณมากๆ เลยนะคะ',
      concise: 'ขอบคุณสำหรับรีวิวครับ',
    },
  };

  beforeEach(async () => {
    mockGenerateContent = jest.fn();
    (GoogleGenAI as unknown as jest.Mock).mockImplementation(() => ({
      models: {
        generateContent: mockGenerateContent,
      },
    }));

    const mockRepo: Partial<jest.Mocked<ReviewRepository>> = {
      create: jest.fn(),
      findPaginatedReviews: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    };

    const mockWorkspaces: Partial<jest.Mocked<WorkspacesService>> = {
      getWorkspaceById: jest.fn().mockResolvedValue(mockWorkspace),
    };

    const mockBilling: Partial<jest.Mocked<BillingService>> = {
      consumeWorkspaceCredit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: ReviewRepository, useValue: mockRepo },
        { provide: WorkspacesService, useValue: mockWorkspaces },
        { provide: BillingService, useValue: mockBilling },
      ],
    }).compile();

    service = module.get<ReviewsService>(ReviewsService);
    reviewRepo = module.get(ReviewRepository);
    workspacesService = module.get(WorkspacesService);
    billingService = module.get(BillingService);

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createAndAnalyze', () => {
    it('should throw ForbiddenException when workspace credits are exhausted', async () => {
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: false,
        allowAutoPilot: false,
        reason: 'Insufficient credits',
      });

      await expect(
        service.createAndAnalyze(WORKSPACE_ID, {
          source: 'GOOGLE',
          rating: 5,
          content: 'Great service!',
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(mockGenerateContent).not.toHaveBeenCalled();
      expect(reviewRepo.create).not.toHaveBeenCalled();
    });

    it('should analyze review with Gemini, use provided customerName, and save review', async () => {
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      mockGenerateContent.mockResolvedValue({
        text: JSON.stringify(mockGeminiAnalysis),
      });
      reviewRepo.create.mockResolvedValue({
        id: REVIEW_ID,
        status: 'PENDING',
      } as any);

      const result = await service.createAndAnalyze(WORKSPACE_ID, {
        source: 'GOOGLE',
        customerName: 'Khun Somying',
        rating: 5,
        content: 'Very clean clinic and friendly staff',
      });

      expect(billingService.consumeWorkspaceCredit).toHaveBeenCalledWith(
        WORKSPACE_ID,
        1,
      );
      expect(reviewRepo.create).toHaveBeenCalledWith({
        workspaceId: WORKSPACE_ID,
        source: 'GOOGLE',
        customerName: 'Khun Somying',
        rating: 5,
        content: 'Very clean clinic and friendly staff',
        sentiment: 'POSITIVE',
        tags: mockGeminiAnalysis.tags,
        aiDraftReplies: mockGeminiAnalysis.draftReplies,
        status: 'PENDING',
      });
      expect(result.id).toBe(REVIEW_ID);
    });

    it('should fallback customerName and use rating-based fallback analysis when Gemini returns empty or throws', async () => {
      workspacesService.getWorkspaceById.mockResolvedValue({
        ...mockWorkspace,
        guardrailRules: null,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      reviewRepo.create.mockImplementation((data) =>
        Promise.resolve(data as any),
      );

      mockGenerateContent.mockResolvedValueOnce({ text: '' });
      const resPositive = await service.createAndAnalyze(WORKSPACE_ID, {
        source: 'FACEBOOK',
        rating: 4,
        content: 'Good',
      });
      expect(resPositive.customerName).toBe('ลูกค้าทั่วไป');
      expect(resPositive.sentiment).toBe('POSITIVE');

      mockGenerateContent.mockRejectedValueOnce(new Error('API timeout'));
      const resNeutral = await service.createAndAnalyze(WORKSPACE_ID, {
        source: 'GOOGLE',
        rating: 3,
        content: 'Average',
      });
      expect(resNeutral.sentiment).toBe('NEUTRAL');

      mockGenerateContent.mockRejectedValueOnce(new Error('Quota exceeded'));
      const resNegative = await service.createAndAnalyze(WORKSPACE_ID, {
        source: 'WONGNAI',
        rating: 1,
        content: 'Bad experience',
      });
      expect(resNegative.sentiment).toBe('NEGATIVE');
    });
  });

  describe('getReviews', () => {
    it('should delegate paginated query to reviewRepo', async () => {
      const query = { page: 1, limit: 10 };
      reviewRepo.findPaginatedReviews.mockResolvedValue({
        data: [],
        meta: {} as any,
      });

      await service.getReviews(WORKSPACE_ID, query);

      expect(reviewRepo.findPaginatedReviews).toHaveBeenCalledWith(
        WORKSPACE_ID,
        query,
      );
    });
  });

  describe('regenerateDrafts', () => {
    it('should throw NotFoundException when review does not exist in workspace', async () => {
      reviewRepo.findOne.mockResolvedValue(null);

      await expect(
        service.regenerateDrafts(WORKSPACE_ID, REVIEW_ID),
      ).rejects.toThrow(NotFoundException);

      expect(billingService.consumeWorkspaceCredit).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when workspace has insufficient credits', async () => {
      reviewRepo.findOne.mockResolvedValue({
        id: REVIEW_ID,
        content: 'Nice',
        rating: 5,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: false,
        allowAutoPilot: false,
        reason: 'Credit exhausted',
      });

      await expect(
        service.regenerateDrafts(WORKSPACE_ID, REVIEW_ID),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should re-analyze existing review and update drafts', async () => {
      reviewRepo.findOne.mockResolvedValue({
        id: REVIEW_ID,
        content: 'Great doctor',
        rating: 5,
      } as any);
      billingService.consumeWorkspaceCredit.mockResolvedValue({
        allowed: true,
        allowAutoPilot: true,
      });
      mockGenerateContent.mockResolvedValue({
        text: JSON.stringify(mockGeminiAnalysis),
      });
      reviewRepo.update.mockResolvedValue({
        id: REVIEW_ID,
        aiDraftReplies: mockGeminiAnalysis.draftReplies,
      } as any);

      const result = await service.regenerateDrafts(WORKSPACE_ID, REVIEW_ID);

      expect(reviewRepo.update).toHaveBeenCalledWith(REVIEW_ID, {
        sentiment: mockGeminiAnalysis.sentiment,
        tags: mockGeminiAnalysis.tags,
        aiDraftReplies: mockGeminiAnalysis.draftReplies,
      });
      expect(result.id).toBe(REVIEW_ID);
    });
  });

  describe('replyReview', () => {
    it('should throw NotFoundException when review does not exist', async () => {
      reviewRepo.findOne.mockResolvedValue(null);

      await expect(
        service.replyReview(WORKSPACE_ID, REVIEW_ID, 'Thank you'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when review is already REPLIED', async () => {
      reviewRepo.findOne.mockResolvedValue({
        id: REVIEW_ID,
        status: 'REPLIED',
      } as any);

      await expect(
        service.replyReview(WORKSPACE_ID, REVIEW_ID, 'Thank you again'),
      ).rejects.toThrow(BadRequestException);

      expect(reviewRepo.update).not.toHaveBeenCalled();
    });

    it('should save finalReply and update status to REPLIED', async () => {
      reviewRepo.findOne.mockResolvedValue({
        id: REVIEW_ID,
        status: 'PENDING',
      } as any);
      reviewRepo.update.mockResolvedValue({
        id: REVIEW_ID,
        finalReply: 'Thank you very much!',
        status: 'REPLIED',
      } as any);

      const result = await service.replyReview(
        WORKSPACE_ID,
        REVIEW_ID,
        'Thank you very much!',
      );

      expect(reviewRepo.update).toHaveBeenCalledWith(REVIEW_ID, {
        finalReply: 'Thank you very much!',
        status: 'REPLIED',
      });
      expect(result.status).toBe('REPLIED');
    });
  });
});
