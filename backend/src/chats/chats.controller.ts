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
import { ChatsService } from './chats.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WorkspaceGuard } from '../common/guards/workspace.guard';
import { CurrentWorkspace } from '../common/decorators/current-workspace.decorator';
import {
  CreateChannelDto,
  QueryConversationDto,
  SendAdminMessageDto,
  SimulateIncomingChatDto,
  ToggleAutoPilotDto,
} from './dto/chat.dto';

@ApiTags('Chats & Channels (Omnichannel)')
@ApiBearerAuth()
@ApiHeader({
  name: 'x-workspace-id',
  description: 'ID ของร้านค้าที่กำลังใช้งานอยู่',
  required: true,
})
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('chats')
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @ApiOperation({ summary: 'เพิ่มช่องทางแชทใหม่ (LINE / Facebook / Web Test)' })
  @Post('channels')
  async createChannel(
    @CurrentWorkspace() workspaceId: string,
    @Body() dto: CreateChannelDto,
  ) {
    return this.chatsService.createChannel(workspaceId, dto);
  }

  @ApiOperation({ summary: 'ดูรายการช่องทางแชททั้งหมดของร้าน' })
  @Get('channels')
  async getChannels(@CurrentWorkspace() workspaceId: string) {
    return this.chatsService.getChannels(workspaceId);
  }

  @ApiOperation({ summary: 'ดึงรายการห้องแชททั้งหมดใน Unified Inbox' })
  @Get('conversations')
  async getConversations(
    @CurrentWorkspace() workspaceId: string,
    @Query() query: QueryConversationDto,
  ) {
    return this.chatsService.getConversations(workspaceId, query);
  }

  @ApiOperation({ summary: 'เปิดอ่านประวัติข้อความทั้งหมดในห้องแชท' })
  @Get('conversations/:conversationId/messages')
  async getMessages(
    @CurrentWorkspace() workspaceId: string,
    @Param('conversationId') conversationId: string,
  ) {
    return this.chatsService.getConversationMessages(
      workspaceId,
      conversationId,
    );
  }

  @ApiOperation({
    summary: 'แอดมินพิมพ์ส่งข้อความตอบกลับลูกค้า (และปิด Auto-Pilot ห้องนี้อัตโนมัติ)',
  })
  @Post('conversations/:conversationId/messages')
  async sendAdminMessage(
    @CurrentWorkspace() workspaceId: string,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendAdminMessageDto,
  ) {
    return this.chatsService.sendAdminMessage(
      workspaceId,
      conversationId,
      dto.content,
    );
  }

  @ApiOperation({ summary: 'สลับเปิด/ปิดโหมด AI Auto-Pilot รายห้องแชท' })
  @Patch('conversations/:conversationId/auto-pilot')
  async toggleAutoPilot(
    @CurrentWorkspace() workspaceId: string,
    @Param('conversationId') conversationId: string,
    @Body() dto: ToggleAutoPilotDto,
  ) {
    return this.chatsService.toggleAutoPilot(
      workspaceId,
      conversationId,
      dto.isAutoPilot,
    );
  }

  @ApiOperation({
    summary: 'จำลองลูกค้าทักแชทเข้ามา (ทดสอบคุยต่อเนื่อง 1, 2, 3, 4 กับ AI)',
  })
  @Post('simulate')
  async simulateChat(
    @CurrentWorkspace() workspaceId: string,
    @Body() dto: SimulateIncomingChatDto,
  ) {
    return this.chatsService.handleIncomingMessage(workspaceId, dto);
  }
}
