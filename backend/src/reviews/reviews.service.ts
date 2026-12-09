import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { GoogleGenAI, Type } from '@google/genai';
import { ReviewRepository } from './review.repository';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateReviewDto, QueryReviewDto } from './dto/review.dto';
import { BillingService } from '../billing/billing.service';

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);
  private readonly ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  });

  constructor(
    private readonly reviewRepo: ReviewRepository,
    private readonly workspacesService: WorkspacesService,
    private readonly billingService: BillingService,
  ) {}

  private async analyzeWithGemini(
    reviewContent: string,
    rating: number,
    workspace: {
      name: string;
      tonePrompt: string;
      guardrailRules?: string | null;
    },
  ) {
    try {
      const prompt = `
คุณคือผู้ช่วยแอดมินมืออาชีพของร้าน "${workspace.name}"
บุคลิกและน้ำเสียงของร้าน (Tone): ${workspace.tonePrompt}
กฎเหล็กที่ห้ามทำเด็ดขาด (Guardrails): ${workspace.guardrailRules || 'ไม่มี'}

จงวิเคราะห์รีวิวจากลูกค้าด้านล่างนี้:
- คะแนนดาว: ${rating} / 5 ดาว
- ข้อความรีวิว: "${reviewContent}"

สิ่งที่ต้องส่งกลับมาในรูปแบบ JSON:
1. sentiment: ประเมินอารมณ์ของรีวิว ("POSITIVE", "NEUTRAL", หรือ "NEGATIVE")
2. tags: สกัดหัวข้อหรือประเด็นสำคัญจากรีวิวเป็นภาษาไทยสั้นๆ 1-4 คำ (เช่น ["บริการดี", "รอนาน", "ราคาคุ้มค่า"])
3. draftReplies: ร่างคำตอบกลับลูกค้า 3 สไตล์ (formal = สุภาพเป็นทางการ, friendly = เป็นกันเองอบอุ่น, concise = สั้นกระชับ) โดยยึดตาม Tone และ Guardrails ของร้านอย่างเคร่งครัด
`;

      const response = await this.ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sentiment: {
                type: Type.STRING,
                enum: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'],
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              draftReplies: {
                type: Type.OBJECT,
                properties: {
                  formal: { type: Type.STRING },
                  friendly: { type: Type.STRING },
                  concise: { type: Type.STRING },
                },
                required: ['formal', 'friendly', 'concise'],
              },
            },
            required: ['sentiment', 'tags', 'draftReplies'],
          },
        },
      });

      const text = response.text;
      if (!text) {
        throw new Error('Empty response from Gemini');
      }

      return JSON.parse(text);
    } catch (error) {
      this.logger.error('Gemini Analyze Error:', error);
      // กรณี API ขัดข้องหรือโควตาเต็ม ให้คืนค่า Fallback เพื่อไม่ให้การบันทึกรีวิวพัง
      return {
        sentiment:
          rating >= 4 ? 'POSITIVE' : rating === 3 ? 'NEUTRAL' : 'NEGATIVE',
        tags: ['รอการตรวจสอบ'],
        draftReplies: {
          formal:
            'ขอบพระคุณสำหรับความคิดเห็นและรีวิวของคุณลูกค้า ทางเราขอน้อมรับไปพัฒนาการบริการให้ดียิ่งขึ้นครับ/ค่ะ',
          friendly:
            'ขอบคุณมากๆ เลยนะคะสำหรับรีวิว ทางร้านดีใจที่ได้ดูแลและจะพัฒนาให้ดียิ่งขึ้นไปอีกนะคะ',
          concise: 'ขอบคุณสำหรับรีวิวและคำแนะนำครับ/ค่ะ',
        },
      };
    }
  }

  async createAndAnalyze(workspaceId: string, dto: CreateReviewDto) {
    const workspace =
      await this.workspacesService.getWorkspaceById(workspaceId);
    const creditCheck = await this.billingService.consumeWorkspaceCredit(
      workspaceId,
      1,
    );
    if (!creditCheck.allowed) {
      throw new ForbiddenException(creditCheck.reason);
    }

    const analysis = await this.analyzeWithGemini(
      dto.content,
      dto.rating,
      workspace,
    );

    return this.reviewRepo.create({
      workspaceId,
      source: dto.source,
      customerName: dto.customerName || 'ลูกค้าทั่วไป',
      rating: dto.rating,
      content: dto.content,
      sentiment: analysis.sentiment,
      tags: analysis.tags,
      aiDraftReplies: analysis.draftReplies,
      status: 'PENDING',
    });
  }

  async getReviews(workspaceId: string, query: QueryReviewDto) {
    return this.reviewRepo.findPaginatedReviews(workspaceId, query);
  }

  async regenerateDrafts(workspaceId: string, reviewId: string) {
    const review = await this.reviewRepo.findOne({ id: reviewId, workspaceId });
    if (!review) {
      throw new NotFoundException('ไม่พบรีวิวนี้ในร้านค้าของคุณ');
    }

    const creditCheck = await this.billingService.consumeWorkspaceCredit(
      workspaceId,
      1,
    );
    if (!creditCheck.allowed) {
      throw new ForbiddenException(creditCheck.reason);
    }

    const workspace =
      await this.workspacesService.getWorkspaceById(workspaceId);
    const analysis = await this.analyzeWithGemini(
      review.content,
      review.rating,
      workspace,
    );

    return this.reviewRepo.update(review.id, {
      sentiment: analysis.sentiment,
      tags: analysis.tags,
      aiDraftReplies: analysis.draftReplies,
    });
  }

  async replyReview(workspaceId: string, reviewId: string, finalReply: string) {
    const review = await this.reviewRepo.findOne({ id: reviewId, workspaceId });
    if (!review) {
      throw new NotFoundException('ไม่พบรีวิวนี้ในร้านค้าของคุณ');
    }

    if (review.status === 'REPLIED') {
      throw new BadRequestException('รีวิวนี้ถูกตอบกลับไปเรียบร้อยแล้ว');
    }

    return this.reviewRepo.update(review.id, {
      finalReply,
      status: 'REPLIED',
    });
  }
}
