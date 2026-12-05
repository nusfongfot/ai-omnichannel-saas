import 'multer';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { KnowledgeRepository } from './knowledge.repository';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { chunkText } from '../common/helpers/string';
import { PDFParse } from 'pdf-parse';

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private readonly ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  });

  constructor(
    private readonly knowledgeRepo: KnowledgeRepository,
    private readonly workspacesService: WorkspacesService,
  ) {}

  private async generateEmbedding(text: string): Promise<number[]> {
    const response = await this.ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: text,
      config: {
        outputDimensionality: 1536, // บังคับขนาดให้ตรงกับ vector(1536) ใน PostgreSQL
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Failed to generate embedding from Gemini');
    }

    return values;
  }

  private async processAndSaveDocument(
    workspaceId: string,
    title: string,
    rawText: string,
  ) {
    const chunks = chunkText(rawText);
    if (chunks.length === 0) {
      throw new BadRequestException('ไม่พบข้อความที่สามารถอ่านได้ในเอกสารนี้');
    }
    const doc = await this.knowledgeRepo.create({
      workspaceId,
      title,
      status: 'PROCESSING',
    });
    try {
      // วนลูปแปลงแต่ละย่อหน้าเป็น Vector แล้วบันทึกลง pgvector
      for (const chunk of chunks) {
        const embedding = await this.generateEmbedding(chunk);
        await this.knowledgeRepo.insertChunkWithEmbedding(
          doc.id,
          chunk,
          embedding,
        );
      }
      return await this.knowledgeRepo.update(doc.id, { status: 'READY' });
    } catch (error) {
      this.logger.error(`Failed to process document ${doc.id}:`, error);
      await this.knowledgeRepo.update(doc.id, { status: 'FAILED' });
      throw new BadRequestException(
        'เกิดข้อผิดพลาดในการสร้างข้อมูล AI กรุณาลองใหม่อีกครั้ง',
      );
    }
  }

  async addTextKnowledge(workspaceId: string, title: string, content: string) {
    return await this.processAndSaveDocument(workspaceId, title, content);
  }

  async addPdfKnowledge(
    workspaceId: string,
    file: Express.Multer.File,
    customTitle?: string,
  ) {
    if (!file) {
      throw new BadRequestException('กรุณาอัปโหลดไฟล์ PDF');
    }
    const originalName = Buffer.from(file.originalname, 'latin1').toString(
      'utf8',
    );
    const title = customTitle?.trim() || originalName;
    const parser = new PDFParse({ data: file.buffer });
    let extractedText = '';

    try {
      const result = await parser.getText();
      extractedText = result.text;
    } finally {
      await parser.destroy();
    }

    return this.processAndSaveDocument(workspaceId, title, extractedText);
  }

  async getDocuments(workspaceId: string, query: PaginationQueryDto) {
    return this.knowledgeRepo.findPaginatedDocuments(workspaceId, query);
  }

  async deleteDocument(workspaceId: string, documentId: string) {
    const doc = await this.knowledgeRepo.findOne({
      id: documentId,
      workspaceId,
    });
    if (!doc) {
      throw new NotFoundException('ไม่พบเอกสารนี้ในร้านค้าของคุณ');
    }
    return this.knowledgeRepo.delete(doc.id);
  }

  async askKnowledge(
    workspaceId: string,
    question: string,
    chatHistory: { role: 'CUSTOMER' | 'AI' | 'ADMIN'; content: string }[] = [],
  ) {
    const workspace =
      await this.workspacesService.getWorkspaceById(workspaceId);
    const questionEmbedding = await this.generateEmbedding(question);
    const matchedChunks = await this.knowledgeRepo.searchSimilarChunks(
      workspaceId,
      questionEmbedding,
      4,
    );
    const relevantChunks = matchedChunks.filter((c) => c.similarity >= 0.62);
    let contextText = '';

    if (relevantChunks.length === 0) {
      contextText = 'ไม่พบข้อมูลที่เกี่ยวข้องในคลังความรู้ของร้าน';
    } else {
      contextText = relevantChunks
        .map((val, index) => {
          return `[เอกสาร: ${val.documentTitle}]\n${val.content}`;
        })
        .join('\n\n---\n\n');
    }
    const historyText =
      chatHistory.length > 0
        ? chatHistory
            .map(
              (m) =>
                `${m.role === 'CUSTOMER' ? 'ลูกค้า' : 'แอดมิน'}: ${m.content}`,
            )
            .join('\n')
        : 'ยังไม่มีประวัติการสนทนาก่อนหน้า (นี่คือข้อความแรกของลูกค้า)';

    const isOngoingChat = chatHistory.length > 0;
    const prompt = `
คุณคือแอดมินของร้าน "${workspace.name}"
บุคลิกและน้ำเสียง (Tone): ${workspace.tonePrompt}
กฎเหล็กที่ห้ามทำเด็ดขาด (Guardrails): ${workspace.guardrailRules || 'ไม่มี'}

กติกาการตอบแชท:
1. ${
      isOngoingChat
        ? 'กำลังสนทนากันอยู่ต่อเนื่อง: ห้ามทักทายซ้ำ (ห้ามขึ้นต้นด้วยคำว่า สวัสดีค่ะ/ครับ) ให้ตอบต่อจากบริบทล่าสุดทันที'
        : 'นี่คือข้อความแรก: สามารถทักทายลูกค้าอย่างสุภาพได้ 1 ครั้ง'
    }
2. ตอบคำถามโดยอ้างอิงจาก "ข้อมูลคลังความรู้ของร้าน" ด้านล่างนี้เท่านั้น ห้ามแต่งราคาหรือข้อมูลเองเด็ดขาด
3. หากลูกค้าถามข้อมูลร้านที่ไม่มีในคลังความรู้ ให้แจ้งอย่างสุภาพว่าจะให้แอดมินผู้เชี่ยวชาญตรวจสอบและติดต่อกลับ
4. หากลูกค้าชวนคุยเล่นหรือถามเรื่องนอกเหนือจากธุรกิจของร้าน ให้ตอบกลับอย่างสุภาพเป็นกันเอง 1-2 ประโยคสั้นๆ โดยไม่ต้องยัดเยียดข้อมูลคลินิก
5. ตอบสั้น กระชับ อ่านง่ายบนมือถือ (ไม่เกิน 3-5 บรรทัด) และห้ามใช้สัญลักษณ์ Markdown เช่น ** หรือ #

=== ประวัติการสนทนาล่าสุด ===
${historyText}

=== ข้อมูลคลังความรู้ของร้าน ===
${contextText}
==============================

ข้อความล่าสุดจากลูกค้า: "${question}"
`;

    const response = await this.ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    });

    return {
      answer: response.text,
      sources: relevantChunks.map((c) => ({
        documentTitle: c.documentTitle,
        similarity: Number(c.similarity.toFixed(2)),
        snippet: c.content.slice(0, 120) + '...',
      })),
    };
  }
}
