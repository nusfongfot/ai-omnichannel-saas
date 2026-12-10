import { Test, TestingModule } from '@nestjs/testing';
import { KnowledgeController } from '../../src/knowledge/knowledge.controller';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { WorkspaceGuard } from '../../src/common/guards/workspace.guard';

describe('KnowledgeController', () => {
  let controller: KnowledgeController;
  let knowledgeService: jest.Mocked<KnowledgeService>;

  const WORKSPACE_ID = 'ws-uuid-001';
  const DOC_ID = 'doc-uuid-001';

  beforeEach(async () => {
    const mockService: Partial<jest.Mocked<KnowledgeService>> = {
      addTextKnowledge: jest.fn(),
      addPdfKnowledge: jest.fn(),
      getDocuments: jest.fn(),
      deleteDocument: jest.fn(),
      askKnowledge: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [KnowledgeController],
      providers: [{ provide: KnowledgeService, useValue: mockService }],
    })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<KnowledgeController>(KnowledgeController);
    knowledgeService = module.get(KnowledgeService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate addTextKnowledge to knowledgeService', async () => {
    const dto = { title: 'FAQ', content: 'Open 10:00 - 20:00' };
    knowledgeService.addTextKnowledge.mockResolvedValue({ id: DOC_ID } as any);

    const res = await controller.addTextKnowledge(WORKSPACE_ID, dto);

    expect(knowledgeService.addTextKnowledge).toHaveBeenCalledWith(
      WORKSPACE_ID,
      dto.title,
      dto.content,
    );
    expect(res.id).toBe(DOC_ID);
  });

  it('should delegate uploadPdfKnowledge to knowledgeService', async () => {
    const mockFile = { originalname: 'test.pdf' } as Express.Multer.File;
    knowledgeService.addPdfKnowledge.mockResolvedValue({ id: DOC_ID } as any);

    const res = await controller.uploadPdfKnowledge(
      WORKSPACE_ID,
      mockFile,
      'Custom PDF',
    );

    expect(knowledgeService.addPdfKnowledge).toHaveBeenCalledWith(
      WORKSPACE_ID,
      mockFile,
      'Custom PDF',
    );
    expect(res.id).toBe(DOC_ID);
  });

  it('should delegate getDocuments to knowledgeService', async () => {
    const query = { page: 1, limit: 10 };
    knowledgeService.getDocuments.mockResolvedValue({
      data: [],
      meta: {} as any,
    });

    await controller.getDocuments(WORKSPACE_ID, query);

    expect(knowledgeService.getDocuments).toHaveBeenCalledWith(
      WORKSPACE_ID,
      query,
    );
  });

  it('should delegate deleteDocument to knowledgeService', async () => {
    knowledgeService.deleteDocument.mockResolvedValue({ id: DOC_ID } as any);

    await controller.deleteDocument(WORKSPACE_ID, DOC_ID);

    expect(knowledgeService.deleteDocument).toHaveBeenCalledWith(
      WORKSPACE_ID,
      DOC_ID,
    );
  });

  it('should delegate askKnowledge to knowledgeService', async () => {
    const dto = { question: 'How much is Botox?' };
    knowledgeService.askKnowledge.mockResolvedValue({
      answer: '5,000 THB',
      sources: [],
    });

    const res = await controller.askKnowledge(WORKSPACE_ID, dto);

    expect(knowledgeService.askKnowledge).toHaveBeenCalledWith(
      WORKSPACE_ID,
      dto.question,
    );
    expect(res.answer).toBe('5,000 THB');
  });
});
