import { Test, TestingModule } from '@nestjs/testing';
import { WorkspacesController } from '../../src/workspaces/workspaces.controller';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { WorkspaceGuard } from '../../src/common/guards/workspace.guard';
import { ActiveUser } from '../../src/common/decorators/current-user.decorator';

describe('WorkspacesController', () => {
  let controller: WorkspacesController;
  let workspacesService: jest.Mocked<WorkspacesService>;

  const mockActiveUser: ActiveUser = {
    userId: 'user-uuid-001',
    email: 'owner@clinic.com',
  };
  const WORKSPACE_ID = 'ws-uuid-001';

  beforeEach(async () => {
    const mockService: Partial<jest.Mocked<WorkspacesService>> = {
      getUserWorkspaces: jest.fn(),
      createWorkspace: jest.fn(),
      getWorkspaceById: jest.fn(),
      updateSettings: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [WorkspacesController],
      providers: [{ provide: WorkspacesService, useValue: mockService }],
    })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<WorkspacesController>(WorkspacesController);
    workspacesService = module.get(WorkspacesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate getMyWorkspaces to workspacesService.getUserWorkspaces', async () => {
    workspacesService.getUserWorkspaces.mockResolvedValue([]);

    await controller.getMyWorkspaces(mockActiveUser);

    expect(workspacesService.getUserWorkspaces).toHaveBeenCalledWith(
      mockActiveUser.userId,
    );
  });

  it('should delegate createWorkspace to workspacesService.createWorkspace', async () => {
    const dto = { name: 'Branch 2', businessType: 'CLINIC' };
    workspacesService.createWorkspace.mockResolvedValue({
      id: WORKSPACE_ID,
      ...dto,
    } as any);

    const result = await controller.createWorkspace(mockActiveUser, dto);

    expect(workspacesService.createWorkspace).toHaveBeenCalledWith(
      mockActiveUser.userId,
      dto,
    );
    expect(result.id).toBe(WORKSPACE_ID);
  });

  it('should delegate getWorkspace to workspacesService.getWorkspaceById', async () => {
    workspacesService.getWorkspaceById.mockResolvedValue({
      id: WORKSPACE_ID,
    } as any);

    const result = await controller.getWorkspace(WORKSPACE_ID);

    expect(workspacesService.getWorkspaceById).toHaveBeenCalledWith(
      WORKSPACE_ID,
    );
    expect(result.id).toBe(WORKSPACE_ID);
  });

  it('should delegate updateSettings to workspacesService.updateSettings', async () => {
    const dto = { name: 'Renamed Clinic', guardrailRules: 'Strict rules' };
    workspacesService.updateSettings.mockResolvedValue({
      id: WORKSPACE_ID,
      ...dto,
    } as any);

    const result = await controller.updateSettings(WORKSPACE_ID, dto);

    expect(workspacesService.updateSettings).toHaveBeenCalledWith(
      WORKSPACE_ID,
      dto,
    );
    expect(result.name).toBe('Renamed Clinic');
  });
});
