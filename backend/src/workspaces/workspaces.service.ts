import { Injectable, NotFoundException } from '@nestjs/common';
import { WorkspaceRepository } from './workspace.repository';

@Injectable()
export class WorkspacesService {
  constructor(private readonly workspaceRepo: WorkspaceRepository) {}

  async createDefaultForUser(userId: string, userName: string) {
    return this.workspaceRepo.createWithOwner({
      userId,
      name: `ร้านของ ${userName}`,
    });
  }

  async createWorkspace(
    userId: string,
    data: { name: string; businessType?: string; tonePrompt?: string },
  ) {
    return this.workspaceRepo.createWithOwner({
      userId,
      ...data,
    });
  }

  async getUserWorkspaces(userId: string) {
    return this.workspaceRepo.findAllByUserId(userId);
  }

  async getWorkspaceById(id: string) {
    const workspace = await this.workspaceRepo.findById(id);
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }
    return workspace;
  }

  async updateSettings(
    id: string,
    data: {
      name?: string;
      businessType?: string;
      tonePrompt?: string;
      guardrailRules?: string;
    },
  ) {
    return this.workspaceRepo.update(id, data);
  }
}
