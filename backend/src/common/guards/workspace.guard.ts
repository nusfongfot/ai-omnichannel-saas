import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user; // มาจาก JwtAuthGuard

    const workspaceId =
      request.headers['x-workspace-id'] ||
      request.params?.workspaceId ||
      request.query?.workspaceId;

    if (!user || !workspaceId) {
      throw new ForbiddenException('Workspace ID is required');
    }

    const member = await this.prisma.workspaceMember.findFirst({
      where: {
        userId: user.userId,
        workspaceId: String(workspaceId),
      },
    });

    if (!member) {
      throw new ForbiddenException('You do not have access to this workspace');
    }

    // แนบสิทธิ์ (OWNER / ADMIN / STAFF) เข้าไปใน request เผื่อใช้เช็กต่อ
    request.workspaceRole = member.role;
    request.workspaceId = String(workspaceId);
    return true;
  }
}
