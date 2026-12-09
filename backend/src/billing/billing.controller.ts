import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  type ActiveUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { UpgradePlanDto } from './dto/billing.dto';

@ApiTags('Billing & Subscription')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('subscription')
  async getMySubscription(@CurrentUser() user: ActiveUser) {
    return this.billingService.getOrCreateSubscription(user.userId);
  }

  @Post('upgrade')
  async upgradePlan(
    @CurrentUser() user: ActiveUser,
    @Body() dto: UpgradePlanDto,
  ) {
    return this.billingService.upgradePlan(user.userId, dto.planType);
  }
}
