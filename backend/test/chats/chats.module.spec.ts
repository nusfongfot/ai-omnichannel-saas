import { Test, TestingModule } from '@nestjs/testing';
import { ChatsModule } from '../../src/chats/chats.module';
import { ChatsController } from '../../src/chats/chats.controller';
import { ChatsService } from '../../src/chats/chats.service';
import { ChatRepository } from '../../src/chats/chat.repository';
import { ChatsGateway } from '../../src/chats/chats.gateway';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('ChatsModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, ChatsModule],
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
    expect(moduleRef.get<ChatsController>(ChatsController)).toBeInstanceOf(
      ChatsController,
    );
    expect(moduleRef.get<ChatsService>(ChatsService)).toBeInstanceOf(
      ChatsService,
    );
    expect(moduleRef.get<ChatRepository>(ChatRepository)).toBeInstanceOf(
      ChatRepository,
    );
    expect(moduleRef.get<ChatsGateway>(ChatsGateway)).toBeInstanceOf(
      ChatsGateway,
    );
  });
});
