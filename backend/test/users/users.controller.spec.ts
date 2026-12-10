import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from '../../src/users/users.controller';
import { UsersService } from '../../src/users/users.service';
import { ActiveUser } from '../../src/common/decorators/current-user.decorator';
import { UpdateProfileDto } from '../../src/users/dto/update-profile.dto';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: jest.Mocked<UsersService>;

  const mockActiveUser: ActiveUser = {
    userId: 'user-uuid-001',
    email: 'owner@clinic.com',
  };

  const mockUserRecord = {
    id: 'user-uuid-001',
    email: 'owner@clinic.com',
    name: 'Dr. Somchai',
    passwordHash: '',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  beforeEach(async () => {
    const mockService: Partial<jest.Mocked<UsersService>> = {
      findById: jest.fn(),
      updateProfile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    usersService = module.get(UsersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getProfile', () => {
    it('should return profile details for the authenticated user', async () => {
      usersService.findById.mockResolvedValue(mockUserRecord);

      const result = await controller.getProfile(mockActiveUser);

      expect(usersService.findById).toHaveBeenCalledTimes(1);
      expect(usersService.findById).toHaveBeenCalledWith(mockActiveUser.userId);
      expect(result).toEqual(mockUserRecord);
    });
  });

  describe('updateProfile', () => {
    it('should update authenticated user display name and return updated profile', async () => {
      const dto: UpdateProfileDto = { name: 'Dr. Niran' };
      const updatedRecord = { ...mockUserRecord, name: 'Dr. Niran' };
      usersService.updateProfile.mockResolvedValue(updatedRecord);

      const result = await controller.updateProfile(mockActiveUser, dto);

      expect(usersService.updateProfile).toHaveBeenCalledTimes(1);
      expect(usersService.updateProfile).toHaveBeenCalledWith(
        mockActiveUser.userId,
        dto.name,
      );
      expect(result).toEqual(updatedRecord);
    });
  });
});
