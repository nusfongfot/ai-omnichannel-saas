import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,    
  },
})
export class ChatsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatsGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);    
  }

  // ให้ Frontend สั่ง Join เข้าห้องของร้านค้าตัวเอง (แยกห้องตาม workspaceId)
  @SubscribeMessage('join_workspace')
  handleJoinWorkspace(
    @ConnectedSocket() client: Socket,
    @MessageBody() workspaceId: string,
  ) {
    if (!workspaceId) return;
    const roomName = `workspace_${workspaceId}`;
    client.join(roomName);
    this.logger.log(`Client ${client.id} joined room: ${roomName}`);
    return { event: 'joined', room: roomName };
  }

  // ส่งแจ้งเตือนเมื่อมีข้อความใหม่ (ทั้งจากลูกค้า, AI, หรือแอดมินคนอื่น)
  emitNewMessage(
    workspaceId: string,
    payload: {
      conversationId: string;
      message: any;
      suggestedReply?: string;
    },
  ) {
    this.server.to(`workspace_${workspaceId}`).emit('new_message', payload);
  }

  // ส่งแจ้งเตือนให้รีเฟรชรายการห้องแชทด้านซ้าย (เช่น มีลูกค้าใหม่ทักมา หรือเปลี่ยนสถานะ Auto-Pilot)
  emitConversationUpdated(workspaceId: string, conversation: any) {
    this.server
      .to(`workspace_${workspaceId}`)
      .emit('conversation_updated', conversation);
  }
}
