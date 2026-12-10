import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { KnowledgeModule } from '../../src/knowledge/knowledge.module';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('KnowledgeModule (Integration Test)', () => {
  let app: INestApplication;
  let validAccessToken: string;

  const USER_ID = 'user-uuid-know-001';
  const WORKSPACE_ID = 'ws-uuid-know-001';
  const DOC_ID = 'doc-uuid-know-001';

  const mockPrismaService = {
    workspaceMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockKnowledgeService = {
    addTextKnowledge: jest.fn(),
    addPdfKnowledge: jest.fn(),
    getDocuments: jest.fn(),
    deleteDocument: jest.fn(),
    askKnowledge: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, KnowledgeModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(KnowledgeService)
      .useValue(mockKnowledgeService)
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
        .get('/knowledge')
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(401);
    });

    it('should return 400 or 403 when user does not belong to target workspace', async () => {
      mockPrismaService.workspaceMember.findUnique.mockResolvedValue(null);
      mockPrismaService.workspaceMember.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/knowledge')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', 'unauthorized-ws-id');

      expect([400, 403]).toContain(response.status);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /knowledge/text', () => {
    it('should return 400 Bad Request when required fields are missing', async () => {
      const response = await request(app.getHttpServer())
        .post('/knowledge/text')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ title: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should create text knowledge document and return 201 Created', async () => {
      const dto = {
        title: 'Store Hours',
        content: 'Open daily from 10:00 AM to 8:00 PM',
      };
      mockKnowledgeService.addTextKnowledge.mockResolvedValue({
        id: DOC_ID,
        workspaceId: WORKSPACE_ID,
        title: dto.title,
        status: 'READY',
      });

      const response = await request(app.getHttpServer())
        .post('/knowledge/text')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send(dto)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('READY');
      expect(mockKnowledgeService.addTextKnowledge).toHaveBeenCalledWith(
        WORKSPACE_ID,
        dto.title,
        dto.content,
      );
    });
  });

  describe('POST /knowledge/pdf', () => {
    it('should accept multipart/form-data PDF upload and return 201 Created', async () => {
      mockKnowledgeService.addPdfKnowledge.mockResolvedValue({
        id: DOC_ID,
        title: 'Price List 2026',
        status: 'READY',
      });

      const response = await request(app.getHttpServer())
        .post('/knowledge/pdf')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .field('title', 'Price List 2026')
        .attach('file', Buffer.from('%PDF-1.4 mock content'), {
          filename: 'prices.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(DOC_ID);
      expect(mockKnowledgeService.addPdfKnowledge).toHaveBeenCalledWith(
        WORKSPACE_ID,
        expect.objectContaining({ originalname: 'prices.pdf' }),
        'Price List 2026',
      );
    });

    it('should return 413 Payload Too Large when uploaded file exceeds 10MB', async () => {
      const oversizedBuffer = Buffer.alloc(10.1 * 1024 * 1024); // 10.1 MB

      await request(app.getHttpServer())
        .post('/knowledge/pdf')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .attach('file', oversizedBuffer, {
          filename: 'huge.pdf',
          contentType: 'application/pdf',
        })
        .expect(413);
    }, 15000);
  });

  describe('GET /knowledge & DELETE /knowledge/:documentId', () => {
    it('should return paginated list of knowledge documents', async () => {
      mockKnowledgeService.getDocuments.mockResolvedValue({
        items: [{ id: DOC_ID, title: 'FAQ', status: 'READY' }],
        meta: {
          totalItems: 1,
          itemCount: 1,
          itemsPerPage: 10,
          totalPages: 1,
          currentPage: 1,
        },
      });

      const response = await request(app.getHttpServer())
        .get('/knowledge')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.items).toHaveLength(1);
    });

    it('should delete document by ID and return 200 OK', async () => {
      mockKnowledgeService.deleteDocument.mockResolvedValue({ id: DOC_ID });

      const response = await request(app.getHttpServer())
        .delete(`/knowledge/${DOC_ID}`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockKnowledgeService.deleteDocument).toHaveBeenCalledWith(
        WORKSPACE_ID,
        DOC_ID,
      );
    });
  });

  describe('POST /knowledge/ask', () => {
    it('should return 400 Bad Request when question is empty', async () => {
      const response = await request(app.getHttpServer())
        .post('/knowledge/ask')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ question: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should query RAG knowledge base and return AI answer with sources', async () => {
      mockKnowledgeService.askKnowledge.mockResolvedValue({
        answer: 'Pico Laser costs 3,900 THB per session.',
        sources: [
          {
            documentTitle: 'Price List 2026',
            similarity: 0.89,
            snippet: 'Pico Laser 3,900 THB...',
          },
        ],
      });

      const response = await request(app.getHttpServer())
        .post('/knowledge/ask')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ question: 'How much is Pico Laser?' })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.answer).toBe(
        'Pico Laser costs 3,900 THB per session.',
      );
      expect(response.body.data.sources).toHaveLength(1);
    });
  });
});
