import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';
import { WorkspacesModule } from '../../src/workspaces/workspaces.module';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';

describe('WorkspacesModule (Integration Test)', () => {
  let app: INestApplication;
  let validAccessToken: string;

  const USER_ID = 'user-uuid-ws-001';
  const WORKSPACE_ID = 'ws-uuid-001';

  const mockWorkspace = {
    id: WORKSPACE_ID,
    name: 'Dr. Somchai Aesthetic Clinic',
    businessType: 'CLINIC',
    tonePrompt: 'Polite, warm, and professional',
    guardrailRules: 'Never diagnose medical conditions',
    createdAt: new Date('2026-12-10T10:00:00.000Z'),
    updatedAt: new Date('2026-12-10T10:00:00.000Z'),
  };

  const mockPrismaService = {
    workspaceMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockWorkspacesService = {
    getUserWorkspaces: jest.fn(),
    createWorkspace: jest.fn(),
    getWorkspaceById: jest.fn(),
    updateSettings: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, WorkspacesModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(WorkspacesService)
      .useValue(mockWorkspacesService)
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

  describe('Security & Authentication Guards', () => {
    it('should return 401 Unauthorized when JWT token is missing', async () => {
      await request(app.getHttpServer()).get('/workspaces').expect(401);
    });

    it('should block non-members from accessing workspace details via WorkspaceGuard', async () => {
      mockPrismaService.workspaceMember.findUnique.mockResolvedValue(null);
      mockPrismaService.workspaceMember.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/workspaces/unauthorized-workspace-id')
        .set('Authorization', `Bearer ${validAccessToken}`);

      expect([400, 403]).toContain(response.status);
      expect(response.body.success).toBe(false);
      expect(mockWorkspacesService.getWorkspaceById).not.toHaveBeenCalled();
    });
  });

  describe('GET /workspaces & POST /workspaces', () => {
    it('should return list of workspaces owned or joined by authenticated user', async () => {
      mockWorkspacesService.getUserWorkspaces.mockResolvedValue([
        { role: 'OWNER', ...mockWorkspace },
      ]);

      const response = await request(app.getHttpServer())
        .get('/workspaces')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe(WORKSPACE_ID);
    });

    it('should return 400 Bad Request when creating workspace without required name', async () => {
      const response = await request(app.getHttpServer())
        .post('/workspaces')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send({ name: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(mockWorkspacesService.createWorkspace).not.toHaveBeenCalled();
    });

    it('should create a new workspace and return 201 Created', async () => {
      const dto = {
        name: 'Branch 2 - Khon Kaen',
        businessType: 'CLINIC',
        tonePrompt: 'Friendly local tone',
      };
      mockWorkspacesService.createWorkspace.mockResolvedValue({
        id: 'ws-uuid-002',
        ...dto,
      });

      const response = await request(app.getHttpServer())
        .post('/workspaces')
        .set('Authorization', `Bearer ${validAccessToken}`)
        .send(dto)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Branch 2 - Khon Kaen');
      expect(mockWorkspacesService.createWorkspace).toHaveBeenCalledWith(
        USER_ID,
        dto,
      );
    });
  });

  describe('GET /workspaces/:workspaceId & PATCH /workspaces/:workspaceId/settings', () => {
    it('should return workspace details for authorized member', async () => {
      mockWorkspacesService.getWorkspaceById.mockResolvedValue(mockWorkspace);

      const response = await request(app.getHttpServer())
        .get(`/workspaces/${WORKSPACE_ID}`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(WORKSPACE_ID);
      expect(mockWorkspacesService.getWorkspaceById).toHaveBeenCalledWith(
        WORKSPACE_ID,
      );
    });

    it('should return 400 Bad Request when sending non-whitelisted properties to settings', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/workspaces/${WORKSPACE_ID}/settings`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send({
          name: 'Valid Name',
          id: 'forged-id-hack', // ฟิลด์ที่ไม่อยู่ใน UpdateWorkspaceSettingsDto
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(mockWorkspacesService.updateSettings).not.toHaveBeenCalled();
    });

    it('should update workspace AI tone and guardrail rules and return 200 OK', async () => {
      const updateDto = {
        name: 'Dr. Somchai Flagship Clinic',
        tonePrompt: 'Warm, concise, and polite',
        guardrailRules:
          'Always recommend doctor consultation for medical queries',
      };
      mockWorkspacesService.updateSettings.mockResolvedValue({
        ...mockWorkspace,
        ...updateDto,
      });

      const response = await request(app.getHttpServer())
        .patch(`/workspaces/${WORKSPACE_ID}/settings`)
        .set('Authorization', `Bearer ${validAccessToken}`)
        .set('x-workspace-id', WORKSPACE_ID)
        .send(updateDto)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Dr. Somchai Flagship Clinic');
      expect(response.body.data.guardrailRules).toBe(updateDto.guardrailRules);
      expect(mockWorkspacesService.updateSettings).toHaveBeenCalledWith(
        WORKSPACE_ID,
        updateDto,
      );
    });
  });
});
