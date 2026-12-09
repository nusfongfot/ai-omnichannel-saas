import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BillingRepository } from './billing.repository';
import { PlanType, SUBSCRIPTION_PLANS } from './constants/plans.constant';

@Injectable()
export class BillingService {
  constructor(private readonly billingRepo: BillingRepository) {}

  async getOrCreateSubscription(userId: string) {
    let sub = await this.billingRepo.findByUserId(userId);

    if (!sub) {
      const trialPlan = SUBSCRIPTION_PLANS.FREE_TRIAL;
      const periodEnd = new Date();
      periodEnd.setDate(periodEnd.getDate() + trialPlan.durationDays);

      sub = await this.billingRepo.createSubscription({
        userId,
        planType: 'FREE_TRIAL',
        status: 'ACTIVE',
        remainingCredits: trialPlan.credits,
        currentPeriodEnd: periodEnd,
      });
    }

    const planConfig =
      SUBSCRIPTION_PLANS[sub.planType as PlanType] ||
      SUBSCRIPTION_PLANS.FREE_TRIAL;

    const isExpired = new Date() > new Date(sub.currentPeriodEnd);

    return {
      subscription: {
        ...sub,
        isExpired,
      },
      currentPlan: planConfig,
      availablePlans: Object.values(SUBSCRIPTION_PLANS),
    };
  }

  async upgradePlan(userId: string, targetPlan: 'STARTER' | 'PRO') {
    await this.getOrCreateSubscription(userId);

    const planConfig = SUBSCRIPTION_PLANS[targetPlan];
    const newPeriodEnd = new Date();
    newPeriodEnd.setDate(newPeriodEnd.getDate() + planConfig.durationDays);

    const updated = await this.billingRepo.updateByUserId(userId, {
      planType: targetPlan,
      status: 'ACTIVE',
      remainingCredits: planConfig.credits,
      currentPeriodEnd: newPeriodEnd,
    });

    return {
      message: `อัปเกรดเป็นแพ็กเกจ ${planConfig.name} เรียบร้อยแล้ว`,
      subscription: updated,
      plan: planConfig,
    };
  }

  async validateCanCreateWorkspace(userId: string) {
    const { currentPlan } = await this.getOrCreateSubscription(userId);
    const ownedCount = await this.billingRepo.countOwnedWorkspaces(userId);

    if (ownedCount >= currentPlan.maxWorkspaces) {
      throw new ForbiddenException(
        `แพ็กเกจ ${currentPlan.name} สร้างร้านค้าได้สูงสุด ${currentPlan.maxWorkspaces} ร้าน กรุณาอัปเกรดเป็น Pro Plan เพื่อสร้างได้สูงสุด 3 ร้านค้า`,
      );
    }
  }

  async consumeWorkspaceCredit(
    workspaceId: string,
    amount = 1,
  ): Promise<{
    allowed: boolean;
    allowAutoPilot: boolean;
    reason?: string;
  }> {
    const ownerId = await this.billingRepo.findWorkspaceOwnerId(workspaceId);

    if (!ownerId) {
      throw new NotFoundException('ไม่พบเจ้าของร้านค้านี้ในระบบ');
    }

    const { subscription, currentPlan } =
      await this.getOrCreateSubscription(ownerId);

    if (subscription.isExpired || subscription.status !== 'ACTIVE') {
      return {
        allowed: false,
        allowAutoPilot: false,
        reason: 'แพ็กเกจของคุณหมดอายุแล้ว กรุณาต่ออายุเพื่อใช้งาน AI ต่อ',
      };
    }

    if (subscription.remainingCredits < amount) {
      return {
        allowed: false,
        allowAutoPilot: false,
        reason: 'เครดิต AI ของคุณหมดแล้ว กรุณาอัปเกรดแพ็กเกจเพื่อเพิ่มเครดิต',
      };
    }

    // หักเครดิต
    await this.billingRepo.decrementCredits(ownerId, amount);

    return {
      allowed: true,
      allowAutoPilot: currentPlan.allowAutoPilot,
    };
  }
}
