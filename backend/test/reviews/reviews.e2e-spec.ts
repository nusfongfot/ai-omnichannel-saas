import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { ReviewsModule } from '../../src/reviews/reviews.module';
import { ReviewsService } from '../../src/reviews/reviews.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('ReviewsModule (Integration Test)', () => {
  let app: INestApplication;
  let validAccessToken: string;

  const USER_ID = 'user-uuid-rev-001';
  const WORKSPACE_ID = 'ws-uuid-rev-001';
  const REVIEW_ID = 'rev-uuid-rev-001';

  const mockPrismaService = {
    workspaceMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockReviewsService = {
    createAndAnalyze: jest.fn(),
    getReviews: jest.fn(),
    regenerateDrafts: jest.fn(),
    replyReview: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, ReviewsModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(ReviewsService)
      .useValue(mockReviewsService)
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
      email: 'owner@clinic.com',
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
        .get('/reviews')
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(401);
    });

    it('should return 400 or 403 when user is not a member of the target workspace', async () => {
      mockPrismaService.workspaceMember.findUnique.mockResolvedValue(null);
      mockPrismaService.workspaceMember.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/reviews')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', 'unauthorized-ws-id');

      expect([400, 403]).toContain(response.status);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /reviews', () => {
    it('should return 400 Bad Request when DTO validation fails (e.g. rating out of range or missing content)', async () => {
      const response = await request(app.getHttpServer())
        .post('/reviews')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({
          source: 'GOOGLE',
          rating: 10, // Invalid: must be 1-5
          content: '',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(mockReviewsService.createAndAnalyze).not.toHaveBeenCalled();
    });

    it('should create review, run AI analysis, and return 201 Created', async () => {
      const dto = {
        source: 'GOOGLE_MAPS',
        customerName: 'Khun Somying',
        rating: 5,
        content: 'Doctor is very gentle and professional!',
      };
      const mockCreatedReview = {
        id: REVIEW_ID,
        workspaceId: WORKSPACE_ID,
        ...dto,
        sentiment: 'POSITIVE',
        tags: ['บริการดี', 'คุณหมอมือเบา'],
        aiDraftReplies: {
          formal: 'ขอบพระคุณมากครับ',
          friendly: 'ขอบคุณมากๆ เลยนะคะ',
          concise: 'ขอบคุณสำหรับรีวิวครับ',
        },
        status: 'PENDING',
      };
      mockReviewsService.createAndAnalyze.mockResolvedValue(mockCreatedReview);

      const response = await request(app.getHttpServer())
        .post('/reviews')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send(dto)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.sentiment).toBe('POSITIVE');
      expect(response.body.data.aiDraftReplies).toBeDefined();
      expect(mockReviewsService.createAndAnalyze).toHaveBeenCalledWith(
        WORKSPACE_ID,
        dto,
      );
    });
  });

  describe('GET /reviews', () => {
    it('should return paginated reviews list with query filters', async () => {
      mockReviewsService.getReviews.mockResolvedValue({
        items: [{ id: REVIEW_ID, rating: 5, status: 'PENDING' }],
        meta: {
          totalItems: 1,
          itemCount: 1,
          itemsPerPage: 10,
          totalPages: 1,
          currentPage: 1,
        },
      });

      const response = await request(app.getHttpServer())
        .get('/reviews?status=PENDING&sentiment=POSITIVE')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.items).toHaveLength(1);
    });
  });

  describe('POST /reviews/:reviewId/regenerate & PATCH /reviews/:reviewId/reply', () => {
    it('should regenerate AI draft replies and return 201 Created', async () => {
      mockReviewsService.regenerateDrafts.mockResolvedValue({
        id: REVIEW_ID,
        aiDraftReplies: {
          formal: 'ขอบพระคุณยิ่งครับ',
          friendly: 'ขอบคุณค่า',
          concise: 'ขอบคุณครับ',
        },
      });

      const response = await request(app.getHttpServer())
        .post(`/reviews/${REVIEW_ID}/regenerate`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(mockReviewsService.regenerateDrafts).toHaveBeenCalledWith(
        WORKSPACE_ID,
        REVIEW_ID,
      );
    });

    it('should return 400 Bad Request when finalReply is empty on PATCH reply', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/reviews/${REVIEW_ID}/reply`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ finalReply: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should approve finalReply and mark review status as REPLIED', async () => {
      mockReviewsService.replyReview.mockResolvedValue({
        id: REVIEW_ID,
        finalReply: 'ขอบพระคุณที่ไว้วางใจคลินิกเราครับ',
        status: 'REPLIED',
      });

      const response = await request(app.getHttpServer())
        .patch(`/reviews/${REVIEW_ID}/reply`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({ finalReply: 'ขอบพระคุณที่ไว้วางใจคลินิกเราครับ' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('REPLIED');
      expect(mockReviewsService.replyReview).toHaveBeenCalledWith(
        WORKSPACE_ID,
        REVIEW_ID,
        'ขอบพระคุณที่ไว้วางใจคลินิกเราครับ',
      );
    });
  });
});
