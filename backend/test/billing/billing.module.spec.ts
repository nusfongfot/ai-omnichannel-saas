import { Test, TestingModule } from '@nestjs/testing';
import { BillingModule } from '../../src/billing/billing.module';
import { BillingController } from '../../src/billing/billing.controller';
import { BillingService } from '../../src/billing/billing.service';
import { BillingRepository } from '../../src/billing/billing.repository';
import { PrismaService } from '../../src/prisma/prisma.service';
import { PrismaModule } from '../../src/prisma/prisma.module';

describe('BillingModule', () => {
  let moduleRef: TestingModule;

  const mockPrismaService = {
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

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [BillingModule, PrismaModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
    jest.clearAllMocks();
  });

  it('should compile the module successfully', () => {
    expect(moduleRef).toBeDefined();
  });

  it('should resolve BillingController', () => {
    const controller = moduleRef.get<BillingController>(BillingController);
    expect(controller).toBeInstanceOf(BillingController);
  });

  it('should resolve and export BillingService', () => {
    const service = moduleRef.get<BillingService>(BillingService);
    expect(service).toBeInstanceOf(BillingService);
  });

  it('should resolve BillingRepository', () => {
    const repository = moduleRef.get<BillingRepository>(BillingRepository);
    expect(repository).toBeInstanceOf(BillingRepository);
  });
});
