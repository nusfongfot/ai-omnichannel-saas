import { Module } from '@nestjs/common';
import { ChatsService } from './chats.service';
import { ChatsController } from './chats.controller';
import { ChatRepository } from './chat.repository';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { ChatsGateway } from './chats.gateway';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [KnowledgeModule, BillingModule],
  controllers: [ChatsController],
  providers: [ChatsService, ChatRepository, ChatsGateway],
  exports: [ChatsService],
})
export class ChatsModule {}
