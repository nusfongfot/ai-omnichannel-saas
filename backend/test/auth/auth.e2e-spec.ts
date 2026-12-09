import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AuthModule } from '../../src/auth/auth.module';
import { AuthService } from '../../src/auth/auth.service';
import { UsersService } from '../../src/users/users.service';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('AuthModule (Integration Test)', () => {
  let app: INestApplication;
  const mockVerifyIdToken = jest.fn();

  const mockUser = {
    id: 'user-uuid-1',
    email: 'doctor@clinic.com',
    name: 'Dr. Somchai',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockWorkspaces = [
    {
      id: 'ws-uuid-1',
      name: "Dr. Somchai's Store",
      role: 'OWNER',
    },
  ];

  const mockUsersService = {
    findByEmail: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
  };

  const mockWorkspacesService = {
    createDefaultForUser: jest.fn(),
    getUserWorkspaces: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UsersService)
      .useValue(mockUsersService)
      .overrideProvider(WorkspacesService)
      .useValue(mockWorkspacesService)
      .compile();

    // เข้าไปแทนที่ verifyIdToken ของ googleClient ใน AuthService โดยตรง
    const authService = moduleFixture.get<AuthService>(AuthService);
    (authService as any).googleClient = {
      verifyIdToken: mockVerifyIdToken,
    };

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

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await app.init();
  });

  beforeEach(() => {
    mockVerifyIdToken.mockReset();
    mockUsersService.findByEmail.mockReset();
    mockUsersService.create.mockReset();
    mockUsersService.findById.mockReset();
    mockWorkspacesService.createDefaultForUser.mockReset();
    mockWorkspacesService.getUserWorkspaces.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/google', () => {
    it('should return 400 Bad Request when token is missing', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/google')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should return 401 Unauthorized when Google token is invalid', async () => {
      mockVerifyIdToken.mockRejectedValue(new Error('Invalid Google ID Token'));

      const response = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ token: 'invalid-token' })
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('should create new user and default workspace on first login', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: mockUser.email, name: mockUser.name }),
      });
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockUsersService.create.mockResolvedValue(mockUser);
      mockWorkspacesService.getUserWorkspaces.mockResolvedValue(mockWorkspaces);

      const response = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ token: 'valid-token' })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toEqual(expect.any(String));
      expect(response.body.data.user.email).toBe(mockUser.email);
      expect(mockUsersService.create).toHaveBeenCalledTimes(1);
      expect(mockWorkspacesService.createDefaultForUser).toHaveBeenCalledTimes(1);
    });

    it('should login existing user without creating duplicate records', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: mockUser.email, name: mockUser.name }),
      });
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockWorkspacesService.getUserWorkspaces.mockResolvedValue(mockWorkspaces);

      const response = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ token: 'valid-token' })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(mockUsersService.create).not.toHaveBeenCalled();
      expect(mockWorkspacesService.createDefaultForUser).not.toHaveBeenCalled();
    });
  });

  describe('GET /auth/me', () => {
    it('should return 401 Unauthorized when Authorization header is missing', async () => {
      await request(app.getHttpServer()).get('/auth/me').expect(401);
    });

    it('should authenticate with issued JWT and return user profile', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: mockUser.email, name: mockUser.name }),
      });
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.findById.mockResolvedValue(mockUser);
      mockWorkspacesService.getUserWorkspaces.mockResolvedValue(mockWorkspaces);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ token: 'valid-token' })
        .expect(201);

      const profileRes = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
        .expect(200);

      expect(profileRes.body.success).toBe(true);
      expect(profileRes.body.data.user.id).toBe(mockUser.id);
      expect(profileRes.body.data.workspaces).toEqual(mockWorkspaces);
    });
  });
});
