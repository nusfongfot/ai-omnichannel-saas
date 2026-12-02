import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  constructor(
    private readonly usersService: UsersService,
    private readonly workspacesService: WorkspacesService,
    private readonly jwtService: JwtService,
  ) {}

  async loginWithGoogle(idToken: string) {
    try {
      // 1. ตรวจสอบความถูกต้องของ Google ID Token
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();

      if (!payload || !payload.email) {
        throw new UnauthorizedException('Invalid Google token payload');
      }

      const { email, name } = payload;

      // 2. ค้นหา User ผ่าน UsersService
      let user = await this.usersService.findByEmail(email);

      // 3. ถ้ายังไม่เคยสมัคร ให้สร้าง User ใหม่ + สร้างร้านค้าเริ่มต้นอัตโนมัติ
      if (!user) {
        user = await this.usersService.create({
          email,
          name: name || email.split('@')[0],
        });

        await this.workspacesService.createDefaultForUser(user.id, user.name);
      }

      // 4. ดึงรายการร้านค้าทั้งหมดที่ User นี้ดูแลอยู่
      const workspaces = await this.workspacesService.getUserWorkspaces(
        user.id,
      );

      // 5. ออก JWT Token ของระบบเรา
      const accessToken = this.jwtService.sign({
        sub: user.id,
        email: user.email,
      });

      return {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        workspaces,
      };
    } catch (error: any) {
      this.logger.error('Google Login Error:', error);
      throw new UnauthorizedException(
        error?.message || 'Google authentication failed',
      );
    }
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const workspaces = await this.workspacesService.getUserWorkspaces(user.id);

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      workspaces,
    };
  }
}
