import { Test, TestingModule } from '@nestjs/testing';
import { ChatsController } from '../../src/chats/chats.controller';
import { ChatsService } from '../../src/chats/chats.service';
import { WorkspaceGuard } from '../../src/common/guards/workspace.guard';

describe('ChatsController', () => {
  let controller: ChatsController;
  let chatsService: jest.Mocked<ChatsService>;

  const WORKSPACE_ID = 'ws-uuid-001';
  const CONV_ID = 'conv-uuid-001';

  beforeEach(async () => {
    const mockChatsService: Partial<jest.Mocked<ChatsService>> = {
      createChannel: jest.fn(),
      getChannels: jest.fn(),
      getConversations: jest.fn(),
      getConversationMessages: jest.fn(),
      sendAdminMessage: jest.fn(),
      toggleAutoPilot: jest.fn(),
      handleIncomingMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ChatsController],
      providers: [{ provide: ChatsService, useValue: mockChatsService }],
    })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ChatsController>(ChatsController);
    chatsService = module.get(ChatsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate createChannel to chatsService', async () => {
    const dto = {
      platform: 'LINE',
      channelName: 'Shop',
      externalId: '123',
      accessToken: 'abc',
    };
    chatsService.createChannel.mockResolvedValue({ id: 'ch-1', ...dto } as any);

    const res = await controller.createChannel(WORKSPACE_ID, dto);

    expect(chatsService.createChannel).toHaveBeenCalledWith(WORKSPACE_ID, dto);
    expect(res.id).toBe('ch-1');
  });

  it('should delegate getChannels to chatsService', async () => {
    chatsService.getChannels.mockResolvedValue([]);
    await controller.getChannels(WORKSPACE_ID);
    expect(chatsService.getChannels).toHaveBeenCalledWith(WORKSPACE_ID);
  });

  it('should delegate getConversations to chatsService', async () => {
    const query = { page: 1, limit: 10 };
    chatsService.getConversations.mockResolvedValue({
      data: [],
      meta: {} as any,
    });

    await controller.getConversations(WORKSPACE_ID, query);

    expect(chatsService.getConversations).toHaveBeenCalledWith(
      WORKSPACE_ID,
      query,
    );
  });

  it('should delegate getMessages to chatsService', async () => {
    chatsService.getConversationMessages.mockResolvedValue({} as any);

    await controller.getMessages(WORKSPACE_ID, CONV_ID);

    expect(chatsService.getConversationMessages).toHaveBeenCalledWith(
      WORKSPACE_ID,
      CONV_ID,
    );
  });

  it('should delegate sendAdminMessage to chatsService', async () => {
    chatsService.sendAdminMessage.mockResolvedValue({ id: 'm1' } as any);

    await controller.sendAdminMessage(WORKSPACE_ID, CONV_ID, { content: 'Hi' });

    expect(chatsService.sendAdminMessage).toHaveBeenCalledWith(
      WORKSPACE_ID,
      CONV_ID,
      'Hi',
    );
  });

  it('should delegate toggleAutoPilot to chatsService', async () => {
    chatsService.toggleAutoPilot.mockResolvedValue({
      isAutoPilot: false,
    } as any);

    await controller.toggleAutoPilot(WORKSPACE_ID, CONV_ID, {
      isAutoPilot: false,
    });

    expect(chatsService.toggleAutoPilot).toHaveBeenCalledWith(
      WORKSPACE_ID,
      CONV_ID,
      false,
    );
  });

  it('should delegate simulateChat to chatsService.handleIncomingMessage', async () => {
    const dto = {
      channelId: 'ch-1',
      customerExternalId: 'u-1',
      text: 'Hello',
    };
    chatsService.handleIncomingMessage.mockResolvedValue({
      mode: 'AUTO_PILOT',
    } as any);

    await controller.simulateChat(WORKSPACE_ID, dto);

    expect(chatsService.handleIncomingMessage).toHaveBeenCalledWith(
      WORKSPACE_ID,
      dto,
    );
  });
});
