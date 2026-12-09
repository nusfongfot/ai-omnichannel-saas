import { Test, TestingModule } from '@nestjs/testing';
import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import { AuthService } from '../../src/auth/auth.service';
import { UsersService } from '../../src/users/users.service';
import { WorkspacesService } from '../../src/workspaces/workspaces.service';

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let usersService: jest.Mocked<UsersService>;
  let workspacesService: jest.Mocked<WorkspacesService>;
  let jwtService: jest.Mocked<JwtService>;
  let mockVerifyIdToken: jest.Mock;

  const MOCK_CLIENT_ID = 'https://googleusercontent.com';
  const MOCK_ID_TOKEN = 'valid-google-id-token';
  const MOCK_ACCESS_TOKEN = 'signed-jwt-access-token';

  const mockUser = {
    id: 'user-uuid-1234',
    email: 'doctor@clinic.com',
    name: 'Dr. Somchai',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  };

  const mockWorkspaces = [
    {
      id: 'ws-uuid-0001',
      name: "Dr. Somchai's Store",
      role: 'OWNER',
    },
  ];

  beforeEach(async () => {
    process.env.GOOGLE_CLIENT_ID = MOCK_CLIENT_ID;
    mockVerifyIdToken = jest.fn();

    (OAuth2Client as unknown as jest.Mock).mockImplementation(() => ({
      verifyIdToken: mockVerifyIdToken,
    }));

    const mockUsersService: Partial<jest.Mocked<UsersService>> = {
      findByEmail: jest.fn(),
      create: jest.fn(),
      findById: jest.fn(),
    };

    const mockWorkspacesService: Partial<jest.Mocked<WorkspacesService>> = {
      createDefaultForUser: jest.fn(),
      getUserWorkspaces: jest.fn(),
    };

    const mockJwtService: Partial<jest.Mocked<JwtService>> = {
      sign: jest.fn().mockReturnValue(MOCK_ACCESS_TOKEN),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: WorkspacesService, useValue: mockWorkspacesService },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get(UsersService);
    workspacesService = module.get(WorkspacesService);
    jwtService = module.get(JwtService);

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('loginWithGoogle', () => {
    it('should authenticate an existing user, sign JWT, and return user profile with workspaces', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: mockUser.email,
          name: mockUser.name,
        }),
      });
      usersService.findByEmail.mockResolvedValue(mockUser as any);
      workspacesService.getUserWorkspaces.mockResolvedValue(
        mockWorkspaces as any,
      );

      const result = await service.loginWithGoogle(MOCK_ID_TOKEN);

      expect(mockVerifyIdToken).toHaveBeenCalledWith({
        idToken: MOCK_ID_TOKEN,
        audience: MOCK_CLIENT_ID,
      });
      expect(usersService.findByEmail).toHaveBeenCalledWith(mockUser.email);
      expect(usersService.create).not.toHaveBeenCalled();
      expect(workspacesService.createDefaultForUser).not.toHaveBeenCalled();
      expect(workspacesService.getUserWorkspaces).toHaveBeenCalledWith(
        mockUser.id,
      );
      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
      });
      expect(result).toEqual({
        accessToken: MOCK_ACCESS_TOKEN,
        user: {
          id: mockUser.id,
          email: mockUser.email,
          name: mockUser.name,
        },
        workspaces: mockWorkspaces,
      });
    });

    it('should create a new user and provision a default workspace on first-time login', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: mockUser.email,
          name: mockUser.name,
        }),
      });
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue(mockUser as any);
      workspacesService.getUserWorkspaces.mockResolvedValue(
        mockWorkspaces as any,
      );

      const result = await service.loginWithGoogle(MOCK_ID_TOKEN);

      expect(usersService.create).toHaveBeenCalledWith({
        email: mockUser.email,
        name: mockUser.name,
      });
      expect(workspacesService.createDefaultForUser).toHaveBeenCalledWith(
        mockUser.id,
        mockUser.name,
      );
      expect(result.accessToken).toBe(MOCK_ACCESS_TOKEN);
    });

    it('should fallback to email prefix as user name when Google payload omits name', async () => {
      const emailOnlyUser = { ...mockUser, name: 'doctor' };
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: 'doctor@clinic.com',
          name: undefined,
        }),
      });
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue(emailOnlyUser as any);
      workspacesService.getUserWorkspaces.mockResolvedValue(
        mockWorkspaces as any,
      );

      await service.loginWithGoogle(MOCK_ID_TOKEN);

      expect(usersService.create).toHaveBeenCalledWith({
        email: 'doctor@clinic.com',
        name: 'doctor',
      });
      expect(workspacesService.createDefaultForUser).toHaveBeenCalledWith(
        emailOnlyUser.id,
        'doctor',
      );
    });

    it('should throw UnauthorizedException when Google token payload is null', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => null,
      });

      await expect(service.loginWithGoogle(MOCK_ID_TOKEN)).rejects.toThrow(
        new UnauthorizedException('Invalid Google token payload'),
      );
    });

    it('should throw UnauthorizedException when Google token payload lacks email', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ name: 'No Email User' }),
      });

      await expect(service.loginWithGoogle(MOCK_ID_TOKEN)).rejects.toThrow(
        new UnauthorizedException('Invalid Google token payload'),
      );
    });

    it('should wrap Google verification errors into UnauthorizedException with original message', async () => {
      mockVerifyIdToken.mockRejectedValue(new Error('Token used too late'));

      await expect(service.loginWithGoogle(MOCK_ID_TOKEN)).rejects.toThrow(
        new UnauthorizedException('Token used too late'),
      );
    });

    it('should throw UnauthorizedException with fallback message when error has no message property', async () => {
      mockVerifyIdToken.mockRejectedValue({});

      await expect(service.loginWithGoogle(MOCK_ID_TOKEN)).rejects.toThrow(
        new UnauthorizedException('Google authentication failed'),
      );
    });
  });

  describe('getProfile', () => {
    it('should return user profile and workspaces when user exists', async () => {
      usersService.findById.mockResolvedValue(mockUser as any);
      workspacesService.getUserWorkspaces.mockResolvedValue(
        mockWorkspaces as any,
      );

      const result = await service.getProfile(mockUser.id);

      expect(usersService.findById).toHaveBeenCalledWith(mockUser.id);
      expect(workspacesService.getUserWorkspaces).toHaveBeenCalledWith(
        mockUser.id,
      );
      expect(result).toEqual({
        user: {
          id: mockUser.id,
          email: mockUser.email,
          name: mockUser.name,
        },
        workspaces: mockWorkspaces,
      });
    });

    it('should throw UnauthorizedException when user does not exist', async () => {
      usersService.findById.mockResolvedValue(null);

      await expect(service.getProfile('non-existent-id')).rejects.toThrow(
        new UnauthorizedException('User not found'),
      );
      expect(workspacesService.getUserWorkspaces).not.toHaveBeenCalled();
    });
  });
});
