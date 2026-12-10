import { Injectable, NotFoundException } from '@nestjs/common';
import { WorkspaceRepository } from './workspace.repository';
import { BillingService } from '../billing/billing.service';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly workspaceRepo: WorkspaceRepository,
    private readonly billingService: BillingService,
  ) {}

  async createDefaultForUser(userId: string, userName: string) {
    // ตรวจสอบโควตาจำนวนร้านค้าตามแพ็กเกจก่อนสร้าง
    await this.billingService.validateCanCreateWorkspace(userId);

    return this.workspaceRepo.createWithOwner({
      userId,
      name: `ร้านของ ${userName}`,
    });
  }

  async createWorkspace(
    userId: string,
    data: { name: string; businessType?: string; tonePrompt?: string },
  ) {
    await this.billingService.validateCanCreateWorkspace(userId);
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
