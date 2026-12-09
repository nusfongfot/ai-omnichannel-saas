import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { Socket, Server } from 'socket.io';
import { ChatsGateway } from '../../src/chats/chats.gateway';

describe('ChatsGateway', () => {
  let gateway: ChatsGateway;
  let mockServer: { to: jest.Mock; emit: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ChatsGateway],
    }).compile();

    gateway = module.get<ChatsGateway>(ChatsGateway);

    mockServer = {
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
    };
    gateway.server = mockServer as unknown as Server;

    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('connection lifecycle', () => {
    it('should log client connection and disconnection', () => {
      const mockClient = { id: 'socket-123' } as Socket;

      gateway.handleConnection(mockClient);
      gateway.handleDisconnect(mockClient);

      expect(Logger.prototype.log).toHaveBeenCalledTimes(3);
    });
  });

  describe('handleJoinWorkspace', () => {
    it('should ignore join request when workspaceId is empty', () => {
      const mockClient = {
        id: 'socket-123',
        join: jest.fn(),
      } as unknown as Socket;

      const result = gateway.handleJoinWorkspace(mockClient, '');

      expect(mockClient.join).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    it('should join workspace room and return confirmation payload', () => {
      const mockClient = {
        id: 'socket-123',
        join: jest.fn(),
      } as unknown as Socket;

      const result = gateway.handleJoinWorkspace(mockClient, 'ws-999');

      expect(mockClient.join).toHaveBeenCalledWith('workspace_ws-999');
      expect(result).toEqual({ event: 'joined', room: 'workspace_ws-999' });
    });
  });

  describe('emit events', () => {
    it('should emit new_message event to the target workspace room', () => {
      const payload = { conversationId: 'conv-1', message: { text: 'Hi' } };

      gateway.emitNewMessage('ws-999', payload);

      expect(mockServer.to).toHaveBeenCalledWith('workspace_ws-999');
      expect(mockServer.emit).toHaveBeenCalledWith('new_message', payload);
    });

    it('should emit conversation_updated event to the target workspace room', () => {
      const conv = { id: 'conv-1', unreadCount: 2 };

      gateway.emitConversationUpdated('ws-999', conv);

      expect(mockServer.to).toHaveBeenCalledWith('workspace_ws-999');
      expect(mockServer.emit).toHaveBeenCalledWith(
        'conversation_updated',
        conv,
      );
    });
  });
});
