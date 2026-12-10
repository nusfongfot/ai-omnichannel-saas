import { Test, TestingModule } from '@nestjs/testing';
import { WorkspaceRepository } from '../../src/workspaces/workspace.repository';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('WorkspaceRepository', () => {
  let repository: WorkspaceRepository;
  let prisma: {
    workspace: {
      create: jest.Mock;
    };
    workspaceMember: {
      findMany: jest.Mock;
    };
  };

  const USER_ID = 'user-uuid-001';
  const WORKSPACE_ID = 'ws-uuid-001';

  beforeEach(async () => {
    prisma = {
      workspace: {
        create: jest.fn(),
      },
      workspaceMember: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkspaceRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repository = module.get<WorkspaceRepository>(WorkspaceRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('createWithOwner', () => {
    it('should create workspace with custom businessType and tonePrompt and assign OWNER role', async () => {
      const payload = {
        userId: USER_ID,
        name: 'Aura Beauty Clinic',
        businessType: 'AESTHETIC',
        tonePrompt: 'Friendly and luxury',
      };
      prisma.workspace.create.mockResolvedValue({
        id: WORKSPACE_ID,
        ...payload,
      });

      const result = await repository.createWithOwner(payload);

      expect(prisma.workspace.create).toHaveBeenCalledWith({
        data: {
          name: 'Aura Beauty Clinic',
          businessType: 'AESTHETIC',
          tonePrompt: 'Friendly and luxury',
          members: {
            create: {
              userId: USER_ID,
              role: 'OWNER',
            },
          },
        },
      });
      expect(result.id).toBe(WORKSPACE_ID);
    });

    it('should apply default businessType and tonePrompt when optional fields are omitted', async () => {
      prisma.workspace.create.mockResolvedValue({
        id: WORKSPACE_ID,
        name: 'Default Store',
      });

      await repository.createWithOwner({
        userId: USER_ID,
        name: 'Default Store',
      });

      expect(prisma.workspace.create).toHaveBeenCalledWith({
        data: {
          name: 'Default Store',
          businessType: 'CLINIC',
          tonePrompt: 'ตอบอย่างสุภาพ เป็นมืออาชีพ ใช้คำลงท้าย คะ/ครับ เสมอ',
          members: {
            create: {
              userId: USER_ID,
              role: 'OWNER',
            },
          },
        },
      });
    });
  });

  describe('findAllByUserId', () => {
    it('should query memberships and flatten workspace attributes with member role', async () => {
      prisma.workspaceMember.findMany.mockResolvedValue([
        {
          role: 'OWNER',
          workspace: {
            id: WORKSPACE_ID,
            name: 'Main Branch',
            businessType: 'CLINIC',
          },
        },
        {
          role: 'ADMIN',
          workspace: {
            id: 'ws-uuid-002',
            name: 'Second Branch',
            businessType: 'SPA',
          },
        },
      ]);

      const result = await repository.findAllByUserId(USER_ID);

      expect(prisma.workspaceMember.findMany).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        include: { workspace: true },
      });
      expect(result).toEqual([
        {
          role: 'OWNER',
          id: WORKSPACE_ID,
          name: 'Main Branch',
          businessType: 'CLINIC',
        },
        {
          role: 'ADMIN',
          id: 'ws-uuid-002',
          name: 'Second Branch',
          businessType: 'SPA',
        },
      ]);
    });
  });
});
