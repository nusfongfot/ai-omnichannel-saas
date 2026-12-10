import { Test, TestingModule } from '@nestjs/testing';
import { KnowledgeRepository } from '../../src/knowledge/knowledge.repository';
import { PrismaService } from '../../src/prisma/prisma.service';
import { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto';

describe('KnowledgeRepository', () => {
  let repository: KnowledgeRepository;
  let prisma: {
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
  };

  const WORKSPACE_ID = 'ws-uuid-001';
  const DOC_ID = 'doc-uuid-001';

  beforeEach(async () => {
    prisma = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KnowledgeRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repository = module.get<KnowledgeRepository>(KnowledgeRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('findPaginatedDocuments', () => {
    it('should delegate pagination to BaseRepository with workspace filter and chunk count', async () => {
      const paginateSpy = jest
        .spyOn(repository, 'paginate')
        .mockResolvedValue({ data: [], meta: {} as any });

      const query: PaginationQueryDto = { page: 1, limit: 10, search: 'Promo' };
      await repository.findPaginatedDocuments(WORKSPACE_ID, query);

      expect(paginateSpy).toHaveBeenCalledWith(query, {
        baseWhere: { workspaceId: WORKSPACE_ID },
        searchFields: ['title'],
        include: {
          _count: {
            select: { chunks: true },
          },
        },
      });
    });
  });

  describe('insertChunkWithEmbedding', () => {
    it('should format embedding array as pgvector string and execute raw SQL insert', async () => {
      prisma.$executeRaw.mockResolvedValue(1);
      const embedding = [0.12, -0.45, 0.89];

      await repository.insertChunkWithEmbedding(
        DOC_ID,
        'Pico Laser promotion 3,900 THB',
        embedding,
      );

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      const callArgs = prisma.$executeRaw.mock.calls[0];
      expect(callArgs[2]).toBe(DOC_ID);
      expect(callArgs[3]).toBe('Pico Laser promotion 3,900 THB');
      expect(callArgs[4]).toBe('[0.12,-0.45,0.89]');
    });
  });

  describe('searchSimilarChunks', () => {
    it('should query similar chunks using default limit of 4', async () => {
      const mockResults = [
        {
          id: 'chunk-1',
          content: 'Pico Laser details',
          documentTitle: 'Menu.pdf',
          similarity: 0.88,
        },
      ];
      prisma.$queryRaw.mockResolvedValue(mockResults);

      const result = await repository.searchSimilarChunks(
        WORKSPACE_ID,
        [0.1, 0.2],
      );

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      const callArgs = prisma.$queryRaw.mock.calls[0];
      expect(callArgs[1]).toBe('[0.1,0.2]');
      expect(callArgs[2]).toBe(WORKSPACE_ID);
      expect(callArgs[4]).toBe(4);
      expect(result).toEqual(mockResults);
    });

    it('should query similar chunks with custom limit', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await repository.searchSimilarChunks(WORKSPACE_ID, [0.5, 0.6], 10);

      const callArgs = prisma.$queryRaw.mock.calls[0];
      expect(callArgs[4]).toBe(10);
    });
  });
});
