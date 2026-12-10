import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { PDFParse } from 'pdf-parse';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { KnowledgeRepository } from '../../src/knowledge/knowledge.repository';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import * as stringHelper from '../../src/common/helpers/string';

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn(),
}));

jest.mock('pdf-parse', () => ({
  PDFParse: jest.fn(),
}));

describe('KnowledgeService', () => {
  let service: KnowledgeService;
  let knowledgeRepo: jest.Mocked<KnowledgeRepository>;
  let workspacesService: jest.Mocked<WorkspacesService>;

  let mockEmbedContent: jest.Mock;
  let mockGenerateContent: jest.Mock;
  let mockPdfGetText: jest.Mock;
  let mockPdfDestroy: jest.Mock;

  const WORKSPACE_ID = 'ws-uuid-001';
  const DOC_ID = 'doc-uuid-001';

  beforeEach(async () => {
    mockEmbedContent = jest.fn();
    mockGenerateContent = jest.fn();
    (GoogleGenAI as unknown as jest.Mock).mockImplementation(() => ({
      models: {
        embedContent: mockEmbedContent,
        generateContent: mockGenerateContent,
      },
    }));

    mockPdfGetText = jest.fn();
    mockPdfDestroy = jest.fn().mockResolvedValue(undefined);
    (PDFParse as unknown as jest.Mock).mockImplementation(() => ({
      getText: mockPdfGetText,
      destroy: mockPdfDestroy,
    }));

    const mockRepo: Partial<jest.Mocked<KnowledgeRepository>> = {
      create: jest.fn(),
      update: jest.fn(),
      findPaginatedDocuments: jest.fn(),
      findOne: jest.fn(),
      delete: jest.fn(),
      insertChunkWithEmbedding: jest.fn(),
      searchSimilarChunks: jest.fn(),
    };

    const mockWorkspaces: Partial<jest.Mocked<WorkspacesService>> = {
      getWorkspaceById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KnowledgeService,
        { provide: KnowledgeRepository, useValue: mockRepo },
        { provide: WorkspacesService, useValue: mockWorkspaces },
      ],
    }).compile();

    service = module.get<KnowledgeService>(KnowledgeService);
    knowledgeRepo = module.get(KnowledgeRepository);
    workspacesService = module.get(WorkspacesService);

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('addTextKnowledge', () => {
    it('should throw BadRequestException when text produces zero chunks', async () => {
      jest.spyOn(stringHelper, 'chunkText').mockReturnValue([]);

      await expect(
        service.addTextKnowledge(WORKSPACE_ID, 'Empty Doc', '   '),
      ).rejects.toThrow(BadRequestException);
      expect(knowledgeRepo.create).not.toHaveBeenCalled();
    });

    it('should chunk text, embed each chunk, store vectors, and mark document READY', async () => {
      jest
        .spyOn(stringHelper, 'chunkText')
        .mockReturnValue(['Chunk 1', 'Chunk 2']);
      knowledgeRepo.create.mockResolvedValue({
        id: DOC_ID,
        status: 'PROCESSING',
      } as any);
      mockEmbedContent.mockResolvedValue({
        embeddings: [{ values: [0.1, 0.2, 0.3] }],
      });
      knowledgeRepo.update.mockResolvedValue({
        id: DOC_ID,
        status: 'READY',
      } as any);

      const result = await service.addTextKnowledge(
        WORKSPACE_ID,
        'FAQ',
        'Some long content',
      );

      expect(knowledgeRepo.create).toHaveBeenCalledWith({
        workspaceId: WORKSPACE_ID,
        title: 'FAQ',
        status: 'PROCESSING',
      });
      expect(mockEmbedContent).toHaveBeenCalledTimes(2);
      expect(knowledgeRepo.insertChunkWithEmbedding).toHaveBeenCalledTimes(2);
      expect(knowledgeRepo.update).toHaveBeenCalledWith(DOC_ID, {
        status: 'READY',
      });
      expect(result.status).toBe('READY');
    });

    it('should mark document as FAILED and throw BadRequestException when Gemini returns empty embedding', async () => {
      jest.spyOn(stringHelper, 'chunkText').mockReturnValue(['Chunk 1']);
      knowledgeRepo.create.mockResolvedValue({ id: DOC_ID } as any);
      mockEmbedContent.mockResolvedValue({ embeddings: [{ values: [] }] });

      await expect(
        service.addTextKnowledge(WORKSPACE_ID, 'Broken Doc', 'Content'),
      ).rejects.toThrow(BadRequestException);

      expect(knowledgeRepo.update).toHaveBeenCalledWith(DOC_ID, {
        status: 'FAILED',
      });
    });
  });

  describe('addPdfKnowledge', () => {
    it('should throw BadRequestException when file is not provided', async () => {
      await expect(
        service.addPdfKnowledge(WORKSPACE_ID, undefined as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should extract text from PDF, use customTitle when provided, and always destroy parser', async () => {
      jest.spyOn(stringHelper, 'chunkText').mockReturnValue(['PDF Chunk']);
      mockPdfGetText.mockResolvedValue({ text: 'Extracted PDF text' });
      knowledgeRepo.create.mockResolvedValue({ id: DOC_ID } as any);
      mockEmbedContent.mockResolvedValue({
        embeddings: [{ values: [0.5, 0.6] }],
      });
      knowledgeRepo.update.mockResolvedValue({
        id: DOC_ID,
        title: 'Custom Title',
        status: 'READY',
      } as any);

      const mockFile = {
        originalname: 'clinic-menu.pdf',
        buffer: Buffer.from('fake-pdf'),
      } as Express.Multer.File;

      const result = await service.addPdfKnowledge(
        WORKSPACE_ID,
        mockFile,
        '  Custom Title  ',
      );

      expect(mockPdfGetText).toHaveBeenCalledTimes(1);
      expect(mockPdfDestroy).toHaveBeenCalledTimes(1);
      expect(knowledgeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Custom Title' }),
      );
      expect(result.status).toBe('READY');
    });

    it('should decode latin1 originalname to utf8 when customTitle is omitted', async () => {
      jest.spyOn(stringHelper, 'chunkText').mockReturnValue(['PDF Chunk']);
      mockPdfGetText.mockResolvedValue({ text: 'PDF text' });
      knowledgeRepo.create.mockResolvedValue({ id: DOC_ID } as any);
      mockEmbedContent.mockResolvedValue({
        embeddings: [{ values: [0.1] }],
      });
      knowledgeRepo.update.mockResolvedValue({ id: DOC_ID } as any);

      const utf8Name = 'โปรโมชั่น.pdf';
      const latin1Encoded = Buffer.from(utf8Name, 'utf8').toString('latin1');
      const mockFile = {
        originalname: latin1Encoded,
        buffer: Buffer.from('fake-pdf'),
      } as Express.Multer.File;

      await service.addPdfKnowledge(WORKSPACE_ID, mockFile);

      expect(knowledgeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: utf8Name }),
      );
    });
  });

  describe('getDocuments & deleteDocument', () => {
    it('should return paginated documents for workspace', async () => {
      knowledgeRepo.findPaginatedDocuments.mockResolvedValue({
        data: [],
        meta: {} as any,
      });

      await service.getDocuments(WORKSPACE_ID, { page: 1, limit: 10 });

      expect(knowledgeRepo.findPaginatedDocuments).toHaveBeenCalledWith(
        WORKSPACE_ID,
        { page: 1, limit: 10 },
      );
    });

    it('should throw NotFoundException when deleting a non-existent document', async () => {
      knowledgeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteDocument(WORKSPACE_ID, 'missing-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should delete document when found in workspace', async () => {
      knowledgeRepo.findOne.mockResolvedValue({ id: DOC_ID } as any);
      knowledgeRepo.delete.mockResolvedValue({ id: DOC_ID } as any);

      await service.deleteDocument(WORKSPACE_ID, DOC_ID);

      expect(knowledgeRepo.delete).toHaveBeenCalledWith(DOC_ID);
    });
  });

  describe('askKnowledge (RAG)', () => {
    beforeEach(() => {
      workspacesService.getWorkspaceById.mockResolvedValue({
        id: WORKSPACE_ID,
        name: 'Aura Clinic',
        tonePrompt: 'Polite and helpful',
        guardrailRules: null,
      } as any);
      mockEmbedContent.mockResolvedValue({
        embeddings: [{ values: [0.1, 0.2] }],
      });
    });

    it('should filter out low-similarity chunks (< 0.62) and generate answer without chat history', async () => {
      knowledgeRepo.searchSimilarChunks.mockResolvedValue([
        {
          id: 'c1',
          content: 'Irrelevant info',
          documentTitle: 'Other.pdf',
          similarity: 0.45,
        },
      ]);
      mockGenerateContent.mockResolvedValue({
        text: 'ขออภัยค่ะ แอดมินขอตรวจสอบข้อมูลให้นะคะ',
      });

      const result = await service.askKnowledge(WORKSPACE_ID, 'Unknown topic');

      expect(result.answer).toBe('ขออภัยค่ะ แอดมินขอตรวจสอบข้อมูลให้นะคะ');
      expect(result.sources).toEqual([]);
    });

    it('should include relevant chunks (>= 0.62) and ongoing chat history in Gemini prompt', async () => {
      workspacesService.getWorkspaceById.mockResolvedValue({
        id: WORKSPACE_ID,
        name: 'Aura Clinic',
        tonePrompt: 'Friendly',
        guardrailRules: 'Do not diagnose diseases',
      } as any);

      knowledgeRepo.searchSimilarChunks.mockResolvedValue([
        {
          id: 'c1',
          content: 'Pico Laser costs 3,900 THB per session.',
          documentTitle: 'PriceList.pdf',
          similarity: 0.8543,
        },
      ]);
      mockGenerateContent.mockResolvedValue({
        text: 'ราคา 3,900 บาทต่อครั้งค่ะ',
      });

      const history = [
        { role: 'CUSTOMER' as const, content: 'สวัสดีค่ะ สนใจ Pico' },
        { role: 'AI' as const, content: 'สวัสดีค่ะ ยินดีให้บริการค่ะ' },
      ];
      const result = await service.askKnowledge(
        WORKSPACE_ID,
        'ราคาเท่าไหร่คะ',
        history,
      );
      expect(mockGenerateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gemini-3.5-flash-lite',
          contents: expect.stringContaining('ห้ามทักทายซ้ำ'),
        }),
      );
      expect(result).toEqual({
        answer: 'ราคา 3,900 บาทต่อครั้งค่ะ',
        sources: [
          {
            documentTitle: 'PriceList.pdf',
            similarity: 0.85,
            snippet: 'Pico Laser costs 3,900 THB per session....',
          },
        ],
      });
    });
  });
});
