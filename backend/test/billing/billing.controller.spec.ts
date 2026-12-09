import { Test, TestingModule } from '@nestjs/testing';
import { BillingController } from '../../src/billing/billing.controller';
import { BillingService } from '../../src/billing/billing.service';
import { type ActiveUser } from '../../src/common/decorators/current-user.decorator';
import { SUBSCRIPTION_PLANS } from '../../src/billing/constants/plans.constant';
import { UpgradePlanDto } from '../../src/billing/dto/billing.dto';

describe('BillingController', () => {
  let controller: BillingController;
  let billingService: jest.Mocked<BillingService>;

  const mockActiveUser: ActiveUser = {
    userId: 'user-uuid-1234',
    email: 'owner@clinic.com',
  };

  beforeEach(async () => {
    const mockBillingService: Partial<jest.Mocked<BillingService>> = {
      getOrCreateSubscription: jest.fn(),
      upgradePlan: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BillingController],
      providers: [
        {
          provide: BillingService,
          useValue: mockBillingService,
        },
      ],
    }).compile();

    controller = module.get<BillingController>(BillingController);
    billingService = module.get(BillingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getMySubscription', () => {
    it('should return subscription details for the authenticated user', async () => {
      const expectedResponse = {
        subscription: {
          id: 'sub-uuid-0001',
          userId: mockActiveUser.userId,
          planType: 'FREE_TRIAL',
          status: 'ACTIVE',
          remainingCredits: 50,
          currentPeriodEnd: new Date('2026-12-16T10:00:00.000Z'),
          createdAt: new Date('2026-12-09T10:00:00.000Z'),
          updatedAt: new Date('2026-12-09T10:00:00.000Z'),
          isExpired: false,
        },
        currentPlan: SUBSCRIPTION_PLANS.FREE_TRIAL,
        availablePlans: Object.values(SUBSCRIPTION_PLANS),
      };

      billingService.getOrCreateSubscription.mockResolvedValue(
        expectedResponse,
      );

      const result = await controller.getMySubscription(mockActiveUser);

      expect(billingService.getOrCreateSubscription).toHaveBeenCalledTimes(1);
      expect(billingService.getOrCreateSubscription).toHaveBeenCalledWith(
        mockActiveUser.userId,
      );
      expect(result).toEqual(expectedResponse);
    });

    it('should propagate errors thrown by billingService.getOrCreateSubscription', async () => {
      billingService.getOrCreateSubscription.mockRejectedValue(
        new Error('Database connection failed'),
      );

      await expect(
        controller.getMySubscription(mockActiveUser),
      ).rejects.toThrow('Database connection failed');
    });
  });

  describe('upgradePlan', () => {
    it.each(['STARTER', 'PRO'] as const)(
      'should upgrade user subscription to %s plan',
      async (planType) => {
        const dto: UpgradePlanDto = { planType };
        const planConfig = SUBSCRIPTION_PLANS[planType];
        const expectedResponse = {
          message: `Upgraded to ${planConfig.name}`,
          subscription: {
            id: 'sub-uuid-0001',
            userId: mockActiveUser.userId,
            planType,
            status: 'ACTIVE',
            remainingCredits: planConfig.credits,
            currentPeriodEnd: new Date('2027-01-08T10:00:00.000Z'),
            createdAt: new Date('2026-12-09T10:00:00.000Z'),
            updatedAt: new Date('2026-12-09T10:00:00.000Z'),
          },
          plan: planConfig,
        };

        billingService.upgradePlan.mockResolvedValue(expectedResponse);

        const result = await controller.upgradePlan(mockActiveUser, dto);

        expect(billingService.upgradePlan).toHaveBeenCalledTimes(1);
        expect(billingService.upgradePlan).toHaveBeenCalledWith(
          mockActiveUser.userId,
          planType,
        );
        expect(result).toEqual(expectedResponse);
      },
    );

    it('should propagate errors thrown by billingService.upgradePlan', async () => {
      const dto: UpgradePlanDto = { planType: 'PRO' };
      billingService.upgradePlan.mockRejectedValue(new Error('Upgrade failed'));

      await expect(controller.upgradePlan(mockActiveUser, dto)).rejects.toThrow(
        'Upgrade failed',
      );
    });
  });
});
