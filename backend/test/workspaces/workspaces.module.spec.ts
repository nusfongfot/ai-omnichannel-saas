import { Test, TestingModule } from '@nestjs/testing';
import { WorkspacesModule } from '../../src/workspaces/workspaces.module';
import { WorkspacesController } from '../../src/workspaces/workspaces.controller';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';
import { WorkspaceRepository } from '../../src/workspaces/workspace.repository';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('WorkspacesModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, WorkspacesModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('should compile module and resolve all providers', () => {
    expect(moduleRef).toBeDefined();
    expect(
      moduleRef.get<WorkspacesController>(WorkspacesController),
    ).toBeInstanceOf(WorkspacesController);
    expect(moduleRef.get<WorkspacesService>(WorkspacesService)).toBeInstanceOf(
      WorkspacesService,
    );
    expect(
      moduleRef.get<WorkspaceRepository>(WorkspaceRepository),
    ).toBeInstanceOf(WorkspaceRepository);
  });
});
