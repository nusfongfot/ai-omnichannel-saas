import { PrismaService } from '../../prisma/prisma.service';
import { PaginationQueryDto } from '../dto/pagination-query.dto';
import { PaginatedResult } from '../interfaces/paginated-result.interface';

export abstract class BaseRepository<TModel> {
  protected abstract readonly modelName: string;

  constructor(protected readonly prisma: PrismaService) {}

  protected get model(): any {
    return (this.prisma as any)[this.modelName];
  }

  async findAll(where: Record<string, any> = {}): Promise<TModel[]> {
    return this.model.findMany({ where });
  }

  async findOne(where: Record<string, any>): Promise<TModel | null> {
    return this.model.findFirst({ where });
  }

  async findById(id: string): Promise<TModel | null> {
    return this.model.findUnique({ where: { id } });
  }

  async create(data: Record<string, any>): Promise<TModel> {
    return this.model.create({ data });
  }

  async update(id: string, data: Record<string, any>): Promise<TModel> {
    return this.model.update({ where: { id }, data });
  }

  async delete(id: string): Promise<TModel> {
    return this.model.delete({ where: { id } });
  }

  async paginate(
    query: PaginationQueryDto,
    options: {
      baseWhere?: Record<string, any>; // เงื่อนไขบังคับ เช่น { workspaceId: '...' }
      searchFields?: string[]; // ชื่อคอลัมน์ที่อนุญาตให้ค้นหา เช่น ['content', 'customerName']
      include?: Record<string, any>; // ตารางที่ต้องการ Join มาด้วย
    } = {},
  ): Promise<PaginatedResult<TModel>> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Number(query.limit) || 10);
    const skip = (page - 1) * limit;

    let whereClause: Record<string, any> = { ...(options.baseWhere || {}) };

    if (
      query.search &&
      options.searchFields &&
      options.searchFields.length > 0
    ) {
      whereClause.OR = options.searchFields.map((field) => ({
        [field]: {
          contains: query.search,
          mode: 'insensitive', // ค้นหาแบบไม่สนตัวพิมพ์เล็ก-ใหญ่
        },
      }));
    }

    let queryBuilder = this.model.where(whereClause);
    if (options.include) {
      queryBuilder = queryBuilder.include(options.include);
    }

    const [data, total] = await Promise.all([
      queryBuilder
        .orderBy({ [query.sortBy || 'createdAt']: query.sortOrder || 'desc' })
        .skip(skip)
        .take(limit)
        .findMany(),
      this.model.where(whereClause).count(),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
