import { Injectable } from '@nestjs/common';
import { KnowledgeDocument } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { BaseRepository } from '../common/repositories/base.repository';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

export interface SimilarChunkResult {
  id: string;
  content: string;
  documentTitle: string;
  similarity: number;
}

@Injectable()
export class KnowledgeRepository extends BaseRepository<KnowledgeDocument> {
  protected readonly modelName = 'knowledgeDocument';

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findPaginatedDocuments(workspaceId: string, query: PaginationQueryDto) {
    return this.paginate(query, {
      baseWhere: { workspaceId },
      searchFields: ['title'],
      include: {
        _count: {
          select: { chunks: true }, // นับจำนวนชิ้นส่วน Vector ของแต่ละเอกสารมาโชว์ด้วย
        },
      },
    });
  }

  async insertChunkWithEmbedding(
    documentId: string,
    content: string,
    embedding: number[],
  ): Promise<void> {
    const id = randomUUID();
    // แปลง Array ตัวเลข [0.12, -0.45, ...] เป็น String รูปแบบ '[0.12,-0.45,...]' ของ pgvector
    const vectorString = `[${embedding.join(',')}]`;

    await this.prisma.$executeRaw`
      INSERT INTO "DocumentChunk" ("id", "documentId", "content", "embedding")
      VALUES (${id}, ${documentId}, ${content}, ${vectorString}::vector)
    `;
  }

  async searchSimilarChunks(
    workspaceId: string,
    queryEmbedding: number[],
    limit = 4,
  ): Promise<SimilarChunkResult[]> {
    const vectorString = `[${queryEmbedding.join(',')}]`;

    // ใช้ Operator <=> (Cosine Distance) ของ pgvector: 1 - distance = ค่าความเหมือน (0 ถึง 1)
    return this.prisma.$queryRaw<SimilarChunkResult[]>`
      SELECT
        dc."id",
        dc."content",
        kd."title" AS "documentTitle",
        1 - (dc."embedding" <=> ${vectorString}::vector) AS "similarity"
      FROM "DocumentChunk" dc
      INNER JOIN "KnowledgeDocument" kd ON dc."documentId" = kd."id"
      WHERE kd."workspaceId" = ${workspaceId}
        AND kd."status" = 'READY'
      ORDER BY dc."embedding" <=> ${vectorString}::vector ASC
      LIMIT ${limit}
    `;
  }
}
