import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { validateSignature, webhook } from '@line/bot-sdk';
import { PrismaService } from '../prisma/prisma.service';
import { ChatsService } from '../chats/chats.service';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chatsService: ChatsService,
  ) {}

  async handleLineWebhook(
    channelId: string,
    signature: string,
    rawBody: Buffer,
    body: webhook.CallbackRequest,
  ) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });

    if (!channel || channel.platform !== 'LINE') {
      throw new NotFoundException('LINE Channel not found');
    }

    if (channel.webhookSecret && rawBody) {
      const isValid = validateSignature(
        rawBody.toString('utf8'),
        channel.webhookSecret,
        signature || '',
      );
      if (!isValid) {
        this.logger.warn(`Invalid LINE signature for channel ${channelId}`);
        throw new UnauthorizedException('Invalid LINE signature');
      }
    }

    // วนลูปจัดการ Event ที่ LINE ส่งมา (รองรับทีละหลายข้อความ)
    const events = body.events || [];

    for (const event of events) {
      // รับเฉพาะข้อความตัวอักษร (Text) จากลูกค้า (User)
      if (
        event.type === 'message' &&
        event.message.type === 'text' &&
        event.source?.type === 'user' &&
        event.source.userId
      ) {
        const customerExternalId = event.source.userId;
        const text = event.message.text;
        const replyToken = event.replyToken;

        // โยนเข้าสมองกลกลาง (ดึง RAG + Gemini + บันทึก DB + ยิง Socket + ตอบกลับ LINE)
        await this.chatsService.handleIncomingMessage(
          channel.workspaceId,
          {
            channelId: channel.id,
            customerExternalId,
            text,
          },
          replyToken,
        );
      }
    }

    return { received: true };
  }

  async handleFacebookWebhook(body: any) {
    if (body.object !== 'page' && body.object !== 'instagram') {
      return { received: false };
    }

    const platform = body.object === 'instagram' ? 'INSTAGRAM' : 'FACEBOOK';

    for (const entry of body.entry || []) {
      const accountId  = entry.id; // Page Facebook id/IG

      const channel = await this.prisma.channel.findFirst({
        where: { platform, externalId: accountId  },
      });

      if (!channel) {
        this.logger.warn(`${platform} ID ${accountId} not found in system`);
        continue;
      }

      for (const messagingEvent of entry.messaging || []) {
        // รับเฉพาะข้อความตัวอักษรจากลูกค้า (ไม่รับ echo ที่บอทส่งเอง)
        if (
          messagingEvent.message?.text &&
          !messagingEvent.message.is_echo &&
          messagingEvent.sender?.id
        ) {
          const customerExternalId = messagingEvent.sender.id;
          const text = messagingEvent.message.text;

          await this.chatsService.handleIncomingMessage(channel.workspaceId, {
            channelId: channel.id,
            customerExternalId,
            text,
          });
        }
      }
    }

    return { received: true };
  }
}
