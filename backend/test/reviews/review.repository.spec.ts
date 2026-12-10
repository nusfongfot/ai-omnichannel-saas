import { Test, TestingModule } from '@nestjs/testing';
import { ReviewRepository } from '../../src/reviews/review.repository';
import { PrismaService } from '../../src/prisma/prisma.service';
import { QueryReviewDto } from '../../src/reviews/dto/review.dto';

describe('ReviewRepository', () => {
  let repository: ReviewRepository;

  const WORKSPACE_ID = 'ws-uuid-001';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ReviewRepository, { provide: PrismaService, useValue: {} }],
    }).compile();

    repository = module.get<ReviewRepository>(ReviewRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('findPaginatedReviews', () => {
    it('should paginate reviews with only workspaceId when optional filters are omitted', async () => {
      const paginateSpy = jest
        .spyOn(repository, 'paginate')
        .mockResolvedValue({ data: [], meta: {} as any });

      const query: QueryReviewDto = { page: 1, limit: 10 };
      await repository.findPaginatedReviews(WORKSPACE_ID, query);

      expect(paginateSpy).toHaveBeenCalledWith(query, {
        baseWhere: { workspaceId: WORKSPACE_ID },
        searchFields: ['content', 'customerName'],
      });
    });

    it('should apply status and sentiment filters when provided in query', async () => {
      const paginateSpy = jest
        .spyOn(repository, 'paginate')
        .mockResolvedValue({ data: [], meta: {} as any });

      const query: QueryReviewDto = {
        page: 1,
        limit: 10,
        status: 'PENDING',
        sentiment: 'NEGATIVE',
        search: 'slow',
      };
      await repository.findPaginatedReviews(WORKSPACE_ID, query);

      expect(paginateSpy).toHaveBeenCalledWith(query, {
        baseWhere: {
          workspaceId: WORKSPACE_ID,
          status: 'PENDING',
          sentiment: 'NEGATIVE',
        },
        searchFields: ['content', 'customerName'],
      });
    });
  });
});
