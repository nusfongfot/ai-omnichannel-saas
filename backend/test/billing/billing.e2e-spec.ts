import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { BillingModule } from '../../src/billing/billing.module';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('BillingModule (Integration Test)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let validAccessToken: string;

  const MOCK_USER_ID = 'user-uuid-integration-001';
  const MOCK_EMAIL = 'integration@clinic.com';

  // จำลองสถานะฐานข้อมูลในหน่วยความจำ (In-Memory State) เพื่อให้ทดสอบ Flow ต่อเนื่องได้จริง
  let inMemorySubscription: any = null;

  const mockPrismaService = {
    user: {
      findUnique: jest.fn().mockResolvedValue({
        id: MOCK_USER_ID,
        email: MOCK_EMAIL,
        name: 'Integration Tester',
      }),
    },
    subscription: {
      findUnique: jest
        .fn()
        .mockImplementation(() => Promise.resolve(inMemorySubscription)),
      create: jest.fn().mockImplementation(({ data }) => {
        inMemorySubscription = {
          id: 'sub-uuid-int-001',
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        return Promise.resolve(inMemorySubscription);
      }),
      update: jest.fn().mockImplementation(({ data }) => {
        inMemorySubscription = {
          ...inMemorySubscription,
          ...data,
          updatedAt: new Date(),
        };
        return Promise.resolve(inMemorySubscription);
      }),
    },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, BillingModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    app = moduleFixture.createNestApplication();

    // ตั้งค่า Pipes, Interceptors และ Filters ให้เหมือนใน main.ts ของจริง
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

    // สร้าง JWT Token ของจริงด้วย JwtService เพื่อใช้ยิงผ่าน JwtAuthGuard
    jwtService = moduleFixture.get<JwtService>(JwtService);
    validAccessToken = jwtService.sign({
      sub: MOCK_USER_ID,
      email: MOCK_EMAIL,
    });
  });

  beforeEach(() => {
    inMemorySubscription = null; // รีเซ็ตข้อมูลก่อนเริ่มแต่ละ Test Case
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /billing/subscription', () => {
    it('should return 401 Unauthorized when Authorization header is missing', async () => {
      const response = await request(app.getHttpServer())
        .get('/billing/subscription')
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('should return 401 Unauthorized when JWT token is malformed or invalid', async () => {
      const response = await request(app.getHttpServer())
        .get('/billing/subscription')
        .set('Authorization', 'Bearer invalid-malformed-token')
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('should auto-provision FREE_TRIAL and return 200 OK for authenticated user', async () => {
      const response = await request(app.getHttpServer())
        .get('/billing/subscription')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.subscription.planType).toBe('FREE_TRIAL');
      expect(response.body.data.subscription.remainingCredits).toBe(50);
      expect(response.body.data.availablePlans).toHaveLength(3);
    });
  });

  describe('POST /billing/upgrade', () => {
    it('should return 400 Bad Request when planType fails DTO validation', async () => {
      const response = await request(app.getHttpServer())
        .post('/billing/upgrade')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({ planType: 'INVALID_PLAN_NAME' }) // ส่งค่าที่ไม่อยู่ใน enum ['STARTER', 'PRO']
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should return 400 Bad Request when non-whitelisted properties are sent', async () => {
      const response = await request(app.getHttpServer())
        .post('/billing/upgrade')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({
          planType: 'PRO',
          remainingCredits: 999999, // แอบส่งฟิลด์ที่ไม่อยู่ใน UpgradePlanDto
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should upgrade user plan to PRO, add 5000 credits, and persist state across requests', async () => {
      // 1. ยิงอัปเกรดเป็น PRO
      const upgradeRes = await request(app.getHttpServer())
        .post('/billing/upgrade')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({ planType: 'PRO' })
        .expect(201);

      expect(upgradeRes.body.success).toBe(true);
      expect(upgradeRes.body.data.subscription.planType).toBe('PRO');
      expect(upgradeRes.body.data.subscription.remainingCredits).toBe(5000);

      // 2. ยิง GET อีกรอบเพื่อเช็กว่าข้อมูลถูกอัปเดตต่อเนื่องกันจริง
      const getRes = await request(app.getHttpServer())
        .get('/billing/subscription')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .expect(200);

      expect(getRes.body.data.subscription.planType).toBe('PRO');
      expect(getRes.body.data.subscription.remainingCredits).toBe(5000);
    });
  });
});
