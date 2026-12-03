import { Injectable } from '@nestjs/common';
import { Review } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BaseRepository } from '../common/repositories/base.repository';
import { QueryReviewDto } from './dto/review.dto';

@Injectable()
export class ReviewRepository extends BaseRepository<Review> {
  protected readonly modelName = 'review';

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findPaginatedReviews(workspaceId: string, query: QueryReviewDto) {
    const baseWhere: Record<string, any> = { workspaceId };

    if (query.status) {
      baseWhere.status = query.status;
    }
    if (query.sentiment) {
      baseWhere.sentiment = query.sentiment;
    }
    
    return this.paginate(query, {
      baseWhere,
      searchFields: ['content', 'customerName'],
    });
  }
}
