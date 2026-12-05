import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { KnowledgeService } from './knowledge.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WorkspaceGuard } from '../common/guards/workspace.guard';
import { CurrentWorkspace } from '../common/decorators/current-workspace.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import {
  AskKnowledgeDto,
  CreateTextKnowledgeDto,
  UploadPdfKnowledgeDto,
} from './dto/knowledge.dto';

@ApiTags('Knowledge Base (RAG)')
@ApiBearerAuth()
@ApiHeader({
  name: 'x-workspace-id',
  description: 'ID ของร้านค้าที่กำลังใช้งานอยู่',
  required: true,
})
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @ApiOperation({ summary: 'เพิ่มข้อมูลความรู้แบบพิมพ์ข้อความ (FAQ / โปรโมชั่น)' })
  @Post('text')
  async addTextKnowledge(
    @CurrentWorkspace() workspaceId: string,
    @Body() dto: CreateTextKnowledgeDto,
  ) {
    return this.knowledgeService.addTextKnowledge(
      workspaceId,
      dto.title,
      dto.content,
    );
  }

  @ApiOperation({ summary: 'อัปโหลดไฟล์ PDF เพื่อสอน AI (ไม่เกิน 10MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadPdfKnowledgeDto })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 }, // จำกัดขนาดไฟล์สูงสุด 10MB
    }),
  )
  @Post('pdf')
  async uploadPdfKnowledge(
    @CurrentWorkspace() workspaceId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title?: string,
  ) {
    return this.knowledgeService.addPdfKnowledge(workspaceId, file, title);
  }

  @Get()
  async getDocuments(
    @CurrentWorkspace() workspaceId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.knowledgeService.getDocuments(workspaceId, query);
  }

  @Delete(':documentId')
  async deleteDocument(
    @CurrentWorkspace() workspaceId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.knowledgeService.deleteDocument(workspaceId, documentId);
  }

  @Post('ask')
  async askKnowledge(
    @CurrentWorkspace() workspaceId: string,
    @Body() dto: AskKnowledgeDto,
  ) {
    return this.knowledgeService.askKnowledge(workspaceId, dto.question);
  }
}
