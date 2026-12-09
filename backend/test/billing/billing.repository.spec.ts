import { Test, TestingModule } from '@nestjs/testing';
import { Subscription } from '@prisma/client';
import { BillingRepository } from '../../src/billing/billing.repository';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('BillingRepository', () => {
  let repository: BillingRepository;
  let prisma: {
    subscription: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    workspaceMember: {
      count: jest.Mock;
      findFirst: jest.Mock;
    };
  };

  const USER_ID = 'user-uuid-1234';
  const WORKSPACE_ID = 'workspace-uuid-5678';
  const MOCK_DATE = new Date('2026-12-16T10:00:00.000Z');

  const mockSubscription: Subscription = {
    id: 'sub-uuid-0001',
    userId: USER_ID,
    planType: 'PRO',
    status: 'ACTIVE',
    remainingCredits: 5000,
    currentPeriodEnd: MOCK_DATE,
    createdAt: MOCK_DATE,
    updatedAt: MOCK_DATE,
  };

  beforeEach(async () => {
    prisma = {
      subscription: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      workspaceMember: {
        count: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingRepository,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    repository = module.get<BillingRepository>(BillingRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('findByUserId', () => {
    it('should return a subscription record when found', async () => {
      prisma.subscription.findUnique.mockResolvedValue(mockSubscription);

      const result = await repository.findByUserId(USER_ID);

      expect(prisma.subscription.findUnique).toHaveBeenCalledWith({
        where: { userId: USER_ID },
      });
      expect(result).toEqual(mockSubscription);
    });

    it('should return null when no subscription exists for user', async () => {
      prisma.subscription.findUnique.mockResolvedValue(null);

      const result = await repository.findByUserId(USER_ID);

      expect(prisma.subscription.findUnique).toHaveBeenCalledWith({
        where: { userId: USER_ID },
      });
      expect(result).toBeNull();
    });
  });

  describe('createSubscription', () => {
    it('should create and return a new subscription', async () => {
      const payload = {
        userId: USER_ID,
        planType: 'FREE_TRIAL',
        status: 'ACTIVE',
        remainingCredits: 50,
        currentPeriodEnd: MOCK_DATE,
      };
      prisma.subscription.create.mockResolvedValue({
        ...mockSubscription,
        ...payload,
      });

      const result = await repository.createSubscription(payload);

      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: payload,
      });
      expect(result.planType).toBe('FREE_TRIAL');
      expect(result.remainingCredits).toBe(50);
    });
  });

  describe('updateByUserId', () => {
    it('should update subscription fields by userId and return updated record', async () => {
      const updatePayload = {
        planType: 'STARTER',
        status: 'ACTIVE',
        remainingCredits: 1000,
        currentPeriodEnd: MOCK_DATE,
      };
      prisma.subscription.update.mockResolvedValue({
        ...mockSubscription,
        ...updatePayload,
      });

      const result = await repository.updateByUserId(USER_ID, updatePayload);

      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: updatePayload,
      });
      expect(result.planType).toBe('STARTER');
      expect(result.remainingCredits).toBe(1000);
    });
  });

  describe('decrementCredits', () => {
    it('should atomically decrement remainingCredits by specified amount', async () => {
      prisma.subscription.update.mockResolvedValue({
        ...mockSubscription,
        remainingCredits: 4995,
      });

      const result = await repository.decrementCredits(USER_ID, 5);

      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: {
          remainingCredits: { decrement: 5 },
        },
      });
      expect(result.remainingCredits).toBe(4995);
    });
  });

  describe('countOwnedWorkspaces', () => {
    it('should count workspaces where user has OWNER role', async () => {
      prisma.workspaceMember.count.mockResolvedValue(2);

      const result = await repository.countOwnedWorkspaces(USER_ID);

      expect(prisma.workspaceMember.count).toHaveBeenCalledWith({
        where: {
          userId: USER_ID,
          role: 'OWNER',
        },
      });
      expect(result).toBe(2);
    });
  });

  describe('findWorkspaceOwnerId', () => {
    it('should return owner userId when workspace owner is found', async () => {
      prisma.workspaceMember.findFirst.mockResolvedValue({ userId: USER_ID });

      const result = await repository.findWorkspaceOwnerId(WORKSPACE_ID);

      expect(prisma.workspaceMember.findFirst).toHaveBeenCalledWith({
        where: {
          workspaceId: WORKSPACE_ID,
          role: 'OWNER',
        },
        select: { userId: true },
      });
      expect(result).toBe(USER_ID);
    });

    it('should return null when no OWNER member is found for workspace', async () => {
      prisma.workspaceMember.findFirst.mockResolvedValue(null);

      const result = await repository.findWorkspaceOwnerId(WORKSPACE_ID);

      expect(prisma.workspaceMember.findFirst).toHaveBeenCalledWith({
        where: {
          workspaceId: WORKSPACE_ID,
          role: 'OWNER',
        },
        select: { userId: true },
      });
      expect(result).toBeNull();
    });
  });
});
