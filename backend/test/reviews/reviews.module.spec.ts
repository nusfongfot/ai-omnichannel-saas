import { Test, TestingModule } from '@nestjs/testing';
import { ReviewsModule } from '../../src/reviews/reviews.module';
import { ReviewsController } from '../../src/reviews/reviews.controller';
import { ReviewsService } from '../../src/reviews/reviews.service';
import { ReviewRepository } from '../../src/reviews/review.repository';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('ReviewsModule', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, ReviewsModule],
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
    expect(moduleRef.get<ReviewsController>(ReviewsController)).toBeInstanceOf(
      ReviewsController,
    );
    expect(moduleRef.get<ReviewsService>(ReviewsService)).toBeInstanceOf(
      ReviewsService,
    );
    expect(moduleRef.get<ReviewRepository>(ReviewRepository)).toBeInstanceOf(
      ReviewRepository,
    );
  });
});
