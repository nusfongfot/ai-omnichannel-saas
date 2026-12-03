import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  type ActiveUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({ summary: 'ดูข้อมูลโปรไฟล์ส่วนตัว' })
  @Get('profile')
  async getProfile(@CurrentUser() user: ActiveUser) {
    return this.usersService.findById(user.userId);
  }

  @ApiOperation({ summary: 'แก้ไขชื่อแสดงผลส่วนตัว' })
  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: ActiveUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.userId, dto.name);
  }
}
