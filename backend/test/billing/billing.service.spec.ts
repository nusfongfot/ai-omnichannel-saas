import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Subscription } from '@prisma/client';
import { BillingService } from '../../src/billing/billing.service';
import { BillingRepository } from '../../src/billing/billing.repository';
import { SUBSCRIPTION_PLANS } from '../../src/billing/constants/plans.constant';

describe('BillingService', () => {
  let service: BillingService;
  let billingRepo: jest.Mocked<BillingRepository>;

  const MOCK_NOW = new Date('2026-12-09T10:00:00.000Z');
  const USER_ID = 'user-uuid-1234';
  const WORKSPACE_ID = 'workspace-uuid-5678';

  const createMockSubscription = (
    overrides: Partial<Subscription> = {},
  ): Subscription => ({
    id: 'sub-uuid-0001',
    userId: USER_ID,
    planType: 'FREE_TRIAL',
    status: 'ACTIVE',
    remainingCredits: 50,
    currentPeriodEnd: new Date('2026-12-16T10:00:00.000Z'), // 7 days in future
    createdAt: MOCK_NOW,
    updatedAt: MOCK_NOW,
    ...overrides,
  });

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(MOCK_NOW);

    const mockRepo: Partial<jest.Mocked<BillingRepository>> = {
      findByUserId: jest.fn(),
      createSubscription: jest.fn(),
      updateByUserId: jest.fn(),
      decrementCredits: jest.fn(),
      countOwnedWorkspaces: jest.fn(),
      findWorkspaceOwnerId: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingService,
        {
          provide: BillingRepository,
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<BillingService>(BillingService);
    billingRepo = module.get(BillingRepository);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getOrCreateSubscription', () => {
    it('should return existing active subscription with plan metadata', async () => {
      const existingSub = createMockSubscription({
        planType: 'PRO',
        remainingCredits: 4500,
      });
      billingRepo.findByUserId.mockResolvedValue(existingSub);

      const result = await service.getOrCreateSubscription(USER_ID);

      expect(billingRepo.findByUserId).toHaveBeenCalledWith(USER_ID);
      expect(billingRepo.createSubscription).not.toHaveBeenCalled();
      expect(result.subscription).toEqual({
        ...existingSub,
        isExpired: false,
      });
      expect(result.currentPlan).toEqual(SUBSCRIPTION_PLANS.PRO);
      expect(result.availablePlans).toEqual(Object.values(SUBSCRIPTION_PLANS));
    });

    it('should auto-provision a 7-day FREE_TRIAL subscription if none exists', async () => {
      billingRepo.findByUserId.mockResolvedValue(null);
      const expectedPeriodEnd = new Date(MOCK_NOW);
      expectedPeriodEnd.setDate(
        expectedPeriodEnd.getDate() +
          SUBSCRIPTION_PLANS.FREE_TRIAL.durationDays,
      );

      const createdSub = createMockSubscription({
        currentPeriodEnd: expectedPeriodEnd,
      });
      billingRepo.createSubscription.mockResolvedValue(createdSub);

      const result = await service.getOrCreateSubscription(USER_ID);

      expect(billingRepo.createSubscription).toHaveBeenCalledWith({
        userId: USER_ID,
        planType: 'FREE_TRIAL',
        status: 'ACTIVE',
        remainingCredits: SUBSCRIPTION_PLANS.FREE_TRIAL.credits,
        currentPeriodEnd: expectedPeriodEnd,
      });
      expect(result.subscription.isExpired).toBe(false);
      expect(result.currentPlan).toEqual(SUBSCRIPTION_PLANS.FREE_TRIAL);
    });

    it('should flag isExpired as true when currentPeriodEnd is in the past', async () => {
      const expiredSub = createMockSubscription({
        currentPeriodEnd: new Date('2026-12-08T10:00:00.000Z'), // 1 day in past
      });
      billingRepo.findByUserId.mockResolvedValue(expiredSub);

      const result = await service.getOrCreateSubscription(USER_ID);

      expect(result.subscription.isExpired).toBe(true);
    });

    it('should fallback to FREE_TRIAL plan config if database contains an unknown planType', async () => {
      const unknownPlanSub = createMockSubscription({
        planType: 'LEGACY_ENTERPRISE',
      });
      billingRepo.findByUserId.mockResolvedValue(unknownPlanSub);

      const result = await service.getOrCreateSubscription(USER_ID);

      expect(result.currentPlan).toEqual(SUBSCRIPTION_PLANS.FREE_TRIAL);
    });
  });

  describe('upgradePlan', () => {
    it.each(['STARTER', 'PRO'] as const)(
      'should upgrade subscription to %s plan and reset credits and billing period',
      async (targetPlan) => {
        const existingSub = createMockSubscription();
        billingRepo.findByUserId.mockResolvedValue(existingSub);

        const planConfig = SUBSCRIPTION_PLANS[targetPlan];
        const expectedPeriodEnd = new Date(MOCK_NOW);
        expectedPeriodEnd.setDate(
          expectedPeriodEnd.getDate() + planConfig.durationDays,
        );

        const updatedSub = createMockSubscription({
          planType: targetPlan,
          status: 'ACTIVE',
          remainingCredits: planConfig.credits,
          currentPeriodEnd: expectedPeriodEnd,
        });
        billingRepo.updateByUserId.mockResolvedValue(updatedSub);

        const result = await service.upgradePlan(USER_ID, targetPlan);

        expect(billingRepo.updateByUserId).toHaveBeenCalledWith(USER_ID, {
          planType: targetPlan,
          status: 'ACTIVE',
          remainingCredits: planConfig.credits,
          currentPeriodEnd: expectedPeriodEnd,
        });
        expect(result.subscription).toEqual(updatedSub);
        expect(result.plan).toEqual(planConfig);
        expect(result.message).toContain(planConfig.name);
      },
    );
  });

  describe('validateCanCreateWorkspace', () => {
    it('should resolve when owned workspace count is below plan limit', async () => {
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({ planType: 'PRO' }), // limit: 3
      );
      billingRepo.countOwnedWorkspaces.mockResolvedValue(2);

      await expect(
        service.validateCanCreateWorkspace(USER_ID),
      ).resolves.toBeUndefined();
      expect(billingRepo.countOwnedWorkspaces).toHaveBeenCalledWith(USER_ID);
    });

    it('should throw ForbiddenException when owned workspace count equals or exceeds plan limit', async () => {
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({ planType: 'STARTER' }), // limit: 1
      );
      billingRepo.countOwnedWorkspaces.mockResolvedValue(1);

      await expect(service.validateCanCreateWorkspace(USER_ID)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('consumeWorkspaceCredit', () => {
    it('should throw NotFoundException when workspace has no owner', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(null);

      await expect(
        service.consumeWorkspaceCredit(WORKSPACE_ID),
      ).rejects.toThrow(NotFoundException);
      expect(billingRepo.findByUserId).not.toHaveBeenCalled();
    });

    it('should deny consumption when subscription is expired', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(USER_ID);
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({
          currentPeriodEnd: new Date('2026-12-01T00:00:00.000Z'), // expired
        }),
      );

      const result = await service.consumeWorkspaceCredit(WORKSPACE_ID, 1);

      expect(result).toEqual({
        allowed: false,
        allowAutoPilot: false,
        reason: expect.any(String),
      });
      expect(billingRepo.decrementCredits).not.toHaveBeenCalled();
    });

    it('should deny consumption when subscription status is not ACTIVE', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(USER_ID);
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({
          status: 'CANCELLED',
        }),
      );

      const result = await service.consumeWorkspaceCredit(WORKSPACE_ID, 1);

      expect(result.allowed).toBe(false);
      expect(result.allowAutoPilot).toBe(false);
      expect(billingRepo.decrementCredits).not.toHaveBeenCalled();
    });

    it('should deny consumption when remainingCredits are insufficient', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(USER_ID);
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({
          remainingCredits: 2,
        }),
      );

      const result = await service.consumeWorkspaceCredit(WORKSPACE_ID, 5);

      expect(result).toEqual({
        allowed: false,
        allowAutoPilot: false,
        reason: expect.any(String),
      });
      expect(billingRepo.decrementCredits).not.toHaveBeenCalled();
    });

    it('should decrement credits using default amount (1) and allow auto-pilot for PRO plan', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(USER_ID);
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({
          planType: 'PRO',
          remainingCredits: 100,
        }),
      );

      const result = await service.consumeWorkspaceCredit(WORKSPACE_ID);

      expect(billingRepo.decrementCredits).toHaveBeenCalledWith(USER_ID, 1);
      expect(result).toEqual({
        allowed: true,
        allowAutoPilot: true,
      });
    });

    it('should decrement custom credit amount and disallow auto-pilot for STARTER plan', async () => {
      billingRepo.findWorkspaceOwnerId.mockResolvedValue(USER_ID);
      billingRepo.findByUserId.mockResolvedValue(
        createMockSubscription({
          planType: 'STARTER',
          remainingCredits: 50,
        }),
      );

      const result = await service.consumeWorkspaceCredit(WORKSPACE_ID, 3);

      expect(billingRepo.decrementCredits).toHaveBeenCalledWith(USER_ID, 3);
      expect(result).toEqual({
        allowed: true,
        allowAutoPilot: false,
      });
    });
  });
});
