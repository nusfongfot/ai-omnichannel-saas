import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { UsersModule } from '../../src/users/users.module';
import { UsersService } from '../../src/users/users.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('UsersModule (Integration Test)', () => {
  let app: INestApplication;
  let validAccessToken: string;

  const USER_ID = 'user-uuid-e2e-001';
  const USER_EMAIL = 'owner@clinic.com';

  const mockUserProfile = {
    id: USER_ID,
    email: USER_EMAIL,
    name: 'Dr. Somchai',
    avatarUrl: null,
    googleId: 'google-id-001',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  const mockUsersService = {
    findById: jest.fn(),
    updateProfile: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, UsersModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UsersService)
      .useValue(mockUsersService)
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
      email: USER_EMAIL,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Security & Authentication Guards', () => {
    it('should return 401 Unauthorized when Authorization header is missing', async () => {
      const response = await request(app.getHttpServer())
        .get('/users/profile')
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('should return 401 Unauthorized when JWT token is malformed or invalid', async () => {
      const response = await request(app.getHttpServer())
        .patch('/users/profile')
        .set('Authorization', 'Bearer malformed-invalid-token')
        .send({ name: 'Hacker' })
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /users/profile', () => {
    it('should return authenticated user profile with 200 OK', async () => {
      mockUsersService.findById.mockResolvedValue(mockUserProfile);

      const response = await request(app.getHttpServer())
        .get('/users/profile')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(USER_ID);
      expect(response.body.data.email).toBe(USER_EMAIL);
      expect(response.body.data.name).toBe('Dr. Somchai');
      expect(mockUsersService.findById).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe('PATCH /users/profile', () => {
    it('should return 400 Bad Request when name is empty or not a string', async () => {
      const response = await request(app.getHttpServer())
        .patch('/users/profile')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({ name: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(mockUsersService.updateProfile).not.toHaveBeenCalled();
    });

    it('should return 400 Bad Request when non-whitelisted fields (e.g. email) are sent', async () => {
      const response = await request(app.getHttpServer())
        .patch('/users/profile')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({
          name: 'Dr. Somchai',
          email: 'hacked@clinic.com',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(mockUsersService.updateProfile).not.toHaveBeenCalled();
    });

    it('should update display name and return updated profile with 200 OK', async () => {
      const updatedProfile = {
        ...mockUserProfile,
        name: 'Dr. Somchai Updated',
      };
      mockUsersService.updateProfile.mockResolvedValue(updatedProfile);

      const response = await request(app.getHttpServer())
        .patch('/users/profile')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({ name: 'Dr. Somchai Updated' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Dr. Somchai Updated');
      expect(mockUsersService.updateProfile).toHaveBeenCalledWith(
        USER_ID,
        'Dr. Somchai Updated',
      );
    });
  });
});
