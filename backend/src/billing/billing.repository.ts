import { Injectable } from '@nestjs/common';
import { Subscription } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BaseRepository } from '../common/repositories/base.repository';

@Injectable()
export class BillingRepository extends BaseRepository<Subscription> {
  protected readonly modelName = 'subscription';

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findByUserId(userId: string): Promise<Subscription | null> {
    return this.prisma.subscription.findUnique({
      where: { userId },
    });
  }

  async createSubscription(data: {
    userId: string;
    planType: string;
    status: string;
    remainingCredits: number;
    currentPeriodEnd: Date;
  }): Promise<Subscription> {
    return this.prisma.subscription.create({
      data,
    });
  }

  async updateByUserId(
    userId: string,
    data: {
      planType: string;
      status: string;
      remainingCredits: number;
      currentPeriodEnd: Date;
    },
  ): Promise<Subscription> {
    return this.prisma.subscription.update({
      where: { userId },
      data,
    });
  }

  async decrementCredits(
    userId: string,
    amount: number,
  ): Promise<Subscription> {
    return this.prisma.subscription.update({
      where: { userId },
      data: {
        remainingCredits: { decrement: amount },
      },
    });
  }

  async countOwnedWorkspaces(userId: string): Promise<number> {
    return this.prisma.workspaceMember.count({
      where: {
        userId,
        role: 'OWNER',
      },
    });
  }

  async findWorkspaceOwnerId(workspaceId: string): Promise<string | null> {
    const ownerMember = await this.prisma.workspaceMember.findFirst({
      where: {
        workspaceId,
        role: 'OWNER',
      },
      select: { userId: true },
    });
    return ownerMember?.userId ?? null;
  }
}
