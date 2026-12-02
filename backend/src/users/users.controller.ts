import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  type ActiveUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  async getProfile(@CurrentUser() user: ActiveUser) {
    return this.usersService.findById(user.userId);
  }

  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: ActiveUser,
    @Body('name') name: string,
  ) {
    return this.usersService.updateProfile(user.userId, name);
  }
}
