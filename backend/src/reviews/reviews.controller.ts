import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WorkspaceGuard } from '../common/guards/workspace.guard';
import { CurrentWorkspace } from '../common/decorators/current-workspace.decorator';
import {
  CreateReviewDto,
  QueryReviewDto,
  ReplyReviewDto,
} from './dto/review.dto';

@ApiBearerAuth()
@ApiHeader({
  name: 'x-workspace-id',
  description: 'ID ของร้านค้าที่กำลังใช้งานอยู่',
  required: true,
})
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  async createReview(
    @CurrentWorkspace() workspaceId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createAndAnalyze(workspaceId, dto);
  }


  @Get()
  async getReviews(
    @CurrentWorkspace() workspaceId: string,
    @Query() query: QueryReviewDto,
  ) {
    return this.reviewsService.getReviews(workspaceId, query);
  }

  @Post(':reviewId/regenerate')
  async regenerateDrafts(
    @CurrentWorkspace() workspaceId: string,
    @Param('reviewId') reviewId: string,
  ) {
    return this.reviewsService.regenerateDrafts(workspaceId, reviewId);
  }

  @ApiOperation({ summary: 'ยืนยันคำตอบสุดท้ายเพื่อปิดงานรีวิว (Approve & Reply)' })
  @Patch(':reviewId/reply')
  async replyReview(
    @CurrentWorkspace() workspaceId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviewsService.replyReview(
      workspaceId,
      reviewId,
      dto.finalReply,
    );
  }
}
