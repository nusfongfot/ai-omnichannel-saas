import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { WebhooksService } from './webhooks.service';

@ApiTags('Webhooks (External Platforms)')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @ApiOperation({ summary: 'รับข้อความอัตโนมัติจาก LINE Official Account' })
  @HttpCode(HttpStatus.OK) // LINE บังคับให้ตอบกลับ HTTP 200 เสมอ
  @Post('line/:channelId')
  async receiveLineWebhook(
    @Param('channelId') channelId: string,
    @Headers('x-line-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: any,
  ) {
    return this.webhooksService.handleLineWebhook(
      channelId,
      signature,
      req.rawBody!,
      body,
    );
  }

  @ApiOperation({ summary: 'ยืนยันตัวตน Webhook กับ Meta (Facebook / Instagram)' })
  @Get('facebook')
  verifyFacebookWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const verifyToken =
      process.env.FACEBOOK_VERIFY_TOKEN || 'my-saas-fb-verify-2026';

    if (mode === 'subscribe' && token === verifyToken) {
      return res.status(HttpStatus.OK).send(challenge);
    }

    throw new BadRequestException('Facebook Verify Token ไม่ถูกต้อง');
  }

  @ApiOperation({ summary: 'รับข้อความอัตโนมัติจาก Facebook Messenger / IG' })
  @HttpCode(HttpStatus.OK)
  @Post('facebook')
  async receiveFacebookWebhook(@Body() body: any) {
    return this.webhooksService.handleFacebookWebhook(body);
  }
}
