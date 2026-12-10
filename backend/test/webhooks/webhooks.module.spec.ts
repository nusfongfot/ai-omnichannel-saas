import { Test, TestingModule } from '@nestjs/testing';
import { WebhooksModule } from '../../src/webhooks/webhooks.module';
import { WebhooksController } from '../../src/webhooks/webhooks.controller';
import { WebhooksService } from '../../src/webhooks/webhooks.service';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('WebhooksModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, WebhooksModule],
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
      moduleRef.get<WebhooksController>(WebhooksController),
    ).toBeInstanceOf(WebhooksController);
    expect(moduleRef.get<WebhooksService>(WebhooksService)).toBeInstanceOf(
      WebhooksService,
    );
  });
});
