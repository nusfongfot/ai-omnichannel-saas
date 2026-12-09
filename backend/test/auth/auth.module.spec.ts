import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthController } from '../../src/auth/auth.controller';
import { AuthService } from '../../src/auth/auth.service';
import { JwtStrategy } from '../../src/auth/jwt.strategy';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthModule } from '../../src/auth/auth.module';

describe('AuthModule', () => {
  let moduleRef: TestingModule;
  const ORIGINAL_ENV = process.env;

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    workspace: {
      create: jest.fn(),
    },
    workspaceMember: {
      findMany: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
    },
    subscription: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('should compile the module and resolve all providers when JWT_SECRET is set', async () => {
    process.env.JWT_SECRET = 'TestCustomJwtSecret2026';

    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    expect(moduleRef).toBeDefined();
    expect(moduleRef.get<AuthController>(AuthController)).toBeInstanceOf(
      AuthController,
    );
    expect(moduleRef.get<AuthService>(AuthService)).toBeInstanceOf(AuthService);
    expect(moduleRef.get<JwtStrategy>(JwtStrategy)).toBeInstanceOf(JwtStrategy);
    expect(moduleRef.get<JwtService>(JwtService)).toBeDefined();
  });

  it('should compile the module using fallback secret when JWT_SECRET is undefined', async () => {
    delete process.env.JWT_SECRET;

    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    expect(moduleRef).toBeDefined();
    expect(moduleRef.get<AuthService>(AuthService)).toBeInstanceOf(AuthService);
  });
});
