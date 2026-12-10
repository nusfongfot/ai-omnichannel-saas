import { Test, TestingModule } from '@nestjs/testing';
import { UsersModule } from '../../src/users/users.module';
import { UsersController } from '../../src/users/users.controller';
import { UsersService } from '../../src/users/users.service';
import { UserRepository } from '../../src/users/user.repository';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('UsersModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, UsersModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('should compile module and resolve all providers', () => {
    expect(moduleRef).toBeDefined();
    expect(moduleRef.get<UsersController>(UsersController)).toBeInstanceOf(
      UsersController,
    );
    expect(moduleRef.get<UsersService>(UsersService)).toBeInstanceOf(
      UsersService,
    );
    expect(moduleRef.get<UserRepository>(UserRepository)).toBeInstanceOf(
      UserRepository,
    );
  });
});
