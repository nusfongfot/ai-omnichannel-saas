import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WorkspaceGuard } from '../common/guards/workspace.guard';
import {
  CurrentUser,
  type ActiveUser,
} from '../common/decorators/current-user.decorator';
import {
  CreateWorkspaceDto,
  UpdateWorkspaceSettingsDto,
} from './dto/workspace.dto';
import { ApiBearerAuth } from '@nestjs/swagger';

@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Get()
  async getMyWorkspaces(@CurrentUser() user: ActiveUser) {
    return this.workspacesService.getUserWorkspaces(user.userId);
  }

  @Post()
  async createWorkspace(
    @CurrentUser() user: ActiveUser,
    @Body() dto: CreateWorkspaceDto,
  ) {
    return this.workspacesService.createWorkspace(user.userId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(WorkspaceGuard)
  @Get(':workspaceId')
  async getWorkspace(@Param('workspaceId') workspaceId: string) {
    return this.workspacesService.getWorkspaceById(workspaceId);
  }

  @ApiBearerAuth()
  @UseGuards(WorkspaceGuard)
  @Patch(':workspaceId/settings')
  async updateSettings(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateWorkspaceSettingsDto,
  ) {
    return this.workspacesService.updateSettings(workspaceId, dto);
  }
}
