import { Test, TestingModule } from '@nestjs/testing';
import { User } from '@prisma/client';
import { UserRepository } from '../../src/users/user.repository';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('UserRepository', () => {
  let repository: UserRepository;

  const mockUser: User = {
    id: 'user-uuid-001',
    email: 'owner@clinic.com',
    name: 'Dr. Somchai',
    passwordHash: '',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UserRepository, { provide: PrismaService, useValue: {} }],
    }).compile();

    repository = module.get<UserRepository>(UserRepository);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('findByEmail', () => {
    it('should delegate to BaseRepository.findOne with email filter and return user when found', async () => {
      const findOneSpy = jest
        .spyOn(repository, 'findOne')
        .mockResolvedValue(mockUser);

      const result = await repository.findByEmail('owner@clinic.com');

      expect(findOneSpy).toHaveBeenCalledTimes(1);
      expect(findOneSpy).toHaveBeenCalledWith({ email: 'owner@clinic.com' });
      expect(result).toEqual(mockUser);
    });

    it('should return null when no user matches the provided email', async () => {
      const findOneSpy = jest
        .spyOn(repository, 'findOne')
        .mockResolvedValue(null);

      const result = await repository.findByEmail('unknown@clinic.com');

      expect(findOneSpy).toHaveBeenCalledWith({ email: 'unknown@clinic.com' });
      expect(result).toBeNull();
    });
  });
});
