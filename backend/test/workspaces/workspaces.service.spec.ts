import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { WorkspaceRepository } from '../../src/workspaces/workspace.repository';
import { BillingService } from '../../src/billing/billing.service';

describe('WorkspacesService', () => {
  let service: WorkspacesService;
  let workspaceRepo: jest.Mocked<WorkspaceRepository>;
  let billingService: jest.Mocked<BillingService>;

  const USER_ID = 'user-uuid-001';
  const WORKSPACE_ID = 'ws-uuid-001';

  const mockWorkspace = {
    id: WORKSPACE_ID,
    name: 'Dr. Somchai Clinic',
    businessType: 'CLINIC',
    tonePrompt: 'Polite',
    guardrailRules: null,
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  beforeEach(async () => {
    const mockRepo: Partial<jest.Mocked<WorkspaceRepository>> = {
      createWithOwner: jest.fn(),
      findAllByUserId: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
    };

    const mockBilling: Partial<jest.Mocked<BillingService>> = {
      validateCanCreateWorkspace: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkspacesService,
        { provide: WorkspaceRepository, useValue: mockRepo },
        { provide: BillingService, useValue: mockBilling },
      ],
    }).compile();

    service = module.get<WorkspacesService>(WorkspacesService);
    workspaceRepo = module.get(WorkspaceRepository);
    billingService = module.get(BillingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createDefaultForUser', () => {
    it('should validate workspace quota and create default workspace for user', async () => {
      billingService.validateCanCreateWorkspace.mockResolvedValue(undefined);
      workspaceRepo.createWithOwner.mockResolvedValue(mockWorkspace as any);

      const result = await service.createDefaultForUser(USER_ID, 'Somchai');

      expect(billingService.validateCanCreateWorkspace).toHaveBeenCalledWith(
        USER_ID,
      );
      expect(workspaceRepo.createWithOwner).toHaveBeenCalledWith({
        userId: USER_ID,
        name: 'ร้านของ Somchai',
      });
      expect(result).toEqual(mockWorkspace);
    });

    it('should propagate ForbiddenException when workspace quota is exceeded', async () => {
      billingService.validateCanCreateWorkspace.mockRejectedValue(
        new ForbiddenException('Workspace limit reached'),
      );

      await expect(
        service.createDefaultForUser(USER_ID, 'Somchai'),
      ).rejects.toThrow(ForbiddenException);
      expect(workspaceRepo.createWithOwner).not.toHaveBeenCalled();
    });
  });

  describe('createWorkspace', () => {
    it('should create workspace with owner and provided details', async () => {
      const payload = {
        name: 'New Branch',
        businessType: 'SPA',
        tonePrompt: 'Relaxing tone',
      };
      workspaceRepo.createWithOwner.mockResolvedValue({
        ...mockWorkspace,
        ...payload,
      } as any);

      const result = await service.createWorkspace(USER_ID, payload);

      expect(workspaceRepo.createWithOwner).toHaveBeenCalledWith({
        userId: USER_ID,
        ...payload,
      });
      expect(result.name).toBe('New Branch');
    });
  });

  describe('getUserWorkspaces', () => {
    it('should return all workspaces belonging to user', async () => {
      const list = [{ role: 'OWNER', ...mockWorkspace }];
      workspaceRepo.findAllByUserId.mockResolvedValue(list as any);

      const result = await service.getUserWorkspaces(USER_ID);

      expect(workspaceRepo.findAllByUserId).toHaveBeenCalledWith(USER_ID);
      expect(result).toEqual(list);
    });
  });

  describe('getWorkspaceById', () => {
    it('should return workspace when found', async () => {
      workspaceRepo.findById.mockResolvedValue(mockWorkspace as any);

      const result = await service.getWorkspaceById(WORKSPACE_ID);

      expect(workspaceRepo.findById).toHaveBeenCalledWith(WORKSPACE_ID);
      expect(result).toEqual(mockWorkspace);
    });

    it('should throw NotFoundException when workspace does not exist', async () => {
      workspaceRepo.findById.mockResolvedValue(null);

      await expect(service.getWorkspaceById('missing-id')).rejects.toThrow(
        new NotFoundException('Workspace not found'),
      );
    });
  });

  describe('updateSettings', () => {
    it('should update workspace settings and return updated record', async () => {
      const updateData = {
        name: 'Updated Clinic',
        guardrailRules: 'No medical diagnosis',
      };
      workspaceRepo.update.mockResolvedValue({
        ...mockWorkspace,
        ...updateData,
      } as any);

      const result = await service.updateSettings(WORKSPACE_ID, updateData);

      expect(workspaceRepo.update).toHaveBeenCalledWith(
        WORKSPACE_ID,
        updateData,
      );
      expect(result.name).toBe('Updated Clinic');
    });
  });
});
