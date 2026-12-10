import { Test, TestingModule } from '@nestjs/testing';
import { ReviewsController } from '../../src/reviews/reviews.controller';
import { ReviewsService } from '../../src/reviews/reviews.service';
import { WorkspaceGuard } from '../../src/common/guards/workspace.guard';

describe('ReviewsController', () => {
  let controller: ReviewsController;
  let reviewsService: jest.Mocked<ReviewsService>;

  const WORKSPACE_ID = 'ws-uuid-001';
  const REVIEW_ID = 'rev-uuid-001';

  beforeEach(async () => {
    const mockService: Partial<jest.Mocked<ReviewsService>> = {
      createAndAnalyze: jest.fn(),
      getReviews: jest.fn(),
      regenerateDrafts: jest.fn(),
      replyReview: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReviewsController],
      providers: [{ provide: ReviewsService, useValue: mockService }],
    })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ReviewsController>(ReviewsController);
    reviewsService = module.get(ReviewsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate createReview to reviewsService.createAndAnalyze', async () => {
    const dto = { source: 'GOOGLE', rating: 5, content: 'Awesome!' };
    reviewsService.createAndAnalyze.mockResolvedValue({ id: REVIEW_ID } as any);

    const res = await controller.createReview(WORKSPACE_ID, dto);

    expect(reviewsService.createAndAnalyze).toHaveBeenCalledWith(
      WORKSPACE_ID,
      dto,
    );
    expect(res.id).toBe(REVIEW_ID);
  });

  it('should delegate getReviews to reviewsService.getReviews', async () => {
    const query = { page: 1, limit: 10 };
    reviewsService.getReviews.mockResolvedValue({ data: [], meta: {} as any });

    await controller.getReviews(WORKSPACE_ID, query);

    expect(reviewsService.getReviews).toHaveBeenCalledWith(WORKSPACE_ID, query);
  });

  it('should delegate regenerateDrafts to reviewsService.regenerateDrafts', async () => {
    reviewsService.regenerateDrafts.mockResolvedValue({ id: REVIEW_ID } as any);

    await controller.regenerateDrafts(WORKSPACE_ID, REVIEW_ID);

    expect(reviewsService.regenerateDrafts).toHaveBeenCalledWith(
      WORKSPACE_ID,
      REVIEW_ID,
    );
  });

  it('should delegate replyReview to reviewsService.replyReview', async () => {
    reviewsService.replyReview.mockResolvedValue({
      id: REVIEW_ID,
      status: 'REPLIED',
    } as any);

    const res = await controller.replyReview(WORKSPACE_ID, REVIEW_ID, {
      finalReply: 'Thank you!',
    });

    expect(reviewsService.replyReview).toHaveBeenCalledWith(
      WORKSPACE_ID,
      REVIEW_ID,
      'Thank you!',
    );
    expect(res.status).toBe('REPLIED');
  });
});
