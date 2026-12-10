import { Test, TestingModule } from '@nestjs/testing';
import { KnowledgeModule } from '../../src/knowledge/knowledge.module';
import { KnowledgeController } from '../../src/knowledge/knowledge.controller';
import { KnowledgeService } from '../../src/knowledge/knowledge.service';
import { KnowledgeRepository } from '../../src/knowledge/knowledge.repository';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('KnowledgeModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, KnowledgeModule],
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
    expect(
      moduleRef.get<KnowledgeController>(KnowledgeController),
    ).toBeInstanceOf(KnowledgeController);
    expect(moduleRef.get<KnowledgeService>(KnowledgeService)).toBeInstanceOf(
      KnowledgeService,
    );
    expect(
      moduleRef.get<KnowledgeRepository>(KnowledgeRepository),
    ).toBeInstanceOf(KnowledgeRepository);
  });
});
