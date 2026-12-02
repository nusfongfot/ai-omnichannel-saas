import { Injectable } from '@nestjs/common';
import { Workspace } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BaseRepository } from '../common/repositories/base.repository';

@Injectable()
export class WorkspaceRepository extends BaseRepository<Workspace> {
  protected readonly modelName = 'workspace';

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createWithOwner(data: {
    userId: string;
    name: string;
    businessType?: string;
    tonePrompt?: string;
  }): Promise<Workspace> {
    return this.prisma.workspace.create({
      data: {
        name: data.name,
        businessType: data.businessType || 'CLINIC',
        tonePrompt:
          data.tonePrompt || 'ตอบอย่างสุภาพ เป็นมืออาชีพ ใช้คำลงท้าย คะ/ครับ เสมอ',
        members: {
          create: {
            userId: data.userId,
            role: 'OWNER',
          },
        },
      },
    });
  }

  async findAllByUserId(userId: string) {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: { userId },
      include: { workspace: true },
    });

    return memberships.map((m) => ({
      role: m.role,
      ...m.workspace,
    }));
  }
}
