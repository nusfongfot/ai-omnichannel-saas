import { Test, TestingModule } from '@nestjs/testing';
import { User } from '@prisma/client';
import { UsersService } from '../../src/users/users.service';
import { UserRepository } from '../../src/users/user.repository';

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: jest.Mocked<UserRepository>;

  const USER_ID = 'user-uuid-001';
  const mockUser: User = {
    id: USER_ID,
    email: 'owner@clinic.com',
    name: 'Dr. Somchai',
    passwordHash: '',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  beforeEach(async () => {
    const mockRepo: Partial<jest.Mocked<UserRepository>> = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UserRepository, useValue: mockRepo },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    userRepo = module.get(UserRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findByEmail', () => {
    it('should return user when email exists', async () => {
      userRepo.findByEmail.mockResolvedValue(mockUser);

      const result = await service.findByEmail('owner@clinic.com');

      expect(userRepo.findByEmail).toHaveBeenCalledWith('owner@clinic.com');
      expect(result).toEqual(mockUser);
    });

    it('should return null when email does not exist', async () => {
      userRepo.findByEmail.mockResolvedValue(null);

      const result = await service.findByEmail('missing@clinic.com');

      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('should return user when id exists', async () => {
      userRepo.findById.mockResolvedValue(mockUser);

      const result = await service.findById(USER_ID);

      expect(userRepo.findById).toHaveBeenCalledWith(USER_ID);
      expect(result).toEqual(mockUser);
    });

    it('should return null when user id is not found', async () => {
      userRepo.findById.mockResolvedValue(null);

      const result = await service.findById('non-existent-id');

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create and return a new user record', async () => {
      const payload = { email: 'new@clinic.com', name: 'Dr. Somying' };
      userRepo.create.mockResolvedValue({ ...mockUser, ...payload });

      const result = await service.create(payload);

      expect(userRepo.create).toHaveBeenCalledWith(payload);
      expect(result.email).toBe('new@clinic.com');
      expect(result.name).toBe('Dr. Somying');
    });
  });

  describe('updateProfile', () => {
    it('should update user display name and return updated record', async () => {
      const updatedUser = { ...mockUser, name: 'Dr. Somchai Updated' };
      userRepo.update.mockResolvedValue(updatedUser);

      const result = await service.updateProfile(
        USER_ID,
        'Dr. Somchai Updated',
      );

      expect(userRepo.update).toHaveBeenCalledWith(USER_ID, {
        name: 'Dr. Somchai Updated',
      });
      expect(result.name).toBe('Dr. Somchai Updated');
    });
  });
});
