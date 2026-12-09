import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from '../../src/auth/auth.controller';
import { AuthService } from '../../src/auth/auth.service';
import { GoogleLoginDto } from '../../src/auth/dto/google-login.dto';
import { type ActiveUser } from '../../src/common/decorators/current-user.decorator';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: jest.Mocked<AuthService>;

  const mockActiveUser: ActiveUser = {
    userId: 'user-uuid-1234',
    email: 'doctor@clinic.com',
  };

  const mockUserProfile = {
    id: 'user-uuid-1234',
    email: 'doctor@clinic.com',
    name: 'Dr. Somchai',
  };

  const mockWorkspaces = [
    {
      id: 'ws-uuid-0001',
      name: "Dr. Somchai's Clinic",
      role: 'OWNER',
    },
  ];

  beforeEach(async () => {
    const mockAuthService: Partial<jest.Mocked<AuthService>> = {
      loginWithGoogle: jest.fn(),
      getProfile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('googleLogin', () => {
    it('should authenticate via Google token and return accessToken, user, and workspaces', async () => {
      const dto: GoogleLoginDto = { token: 'valid-google-id-token' };
      const expectedResponse = {
        accessToken: 'signed-jwt-access-token',
        user: mockUserProfile,
        workspaces: mockWorkspaces,
      };

      authService.loginWithGoogle.mockResolvedValue(expectedResponse as any);

      const result = await controller.googleLogin(dto);

      expect(authService.loginWithGoogle).toHaveBeenCalledTimes(1);
      expect(authService.loginWithGoogle).toHaveBeenCalledWith(dto.token);
      expect(result).toEqual(expectedResponse);
    });

    it('should propagate UnauthorizedException when Google authentication fails', async () => {
      const dto: GoogleLoginDto = { token: 'invalid-google-token' };
      authService.loginWithGoogle.mockRejectedValue(
        new UnauthorizedException('Invalid Google token payload'),
      );

      await expect(controller.googleLogin(dto)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(authService.loginWithGoogle).toHaveBeenCalledWith(dto.token);
    });
  });

  describe('getProfile', () => {
    it('should return user profile and workspaces for the authenticated user', async () => {
      const expectedProfile = {
        user: mockUserProfile,
        workspaces: mockWorkspaces,
      };

      authService.getProfile.mockResolvedValue(expectedProfile as any);

      const result = await controller.getProfile(mockActiveUser);

      expect(authService.getProfile).toHaveBeenCalledTimes(1);
      expect(authService.getProfile).toHaveBeenCalledWith(
        mockActiveUser.userId,
      );
      expect(result).toEqual(expectedProfile);
    });

    it('should propagate UnauthorizedException when user is not found', async () => {
      authService.getProfile.mockRejectedValue(
        new UnauthorizedException('User not found'),
      );

      await expect(controller.getProfile(mockActiveUser)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(authService.getProfile).toHaveBeenCalledWith(
        mockActiveUser.userId,
      );
    });
  });
});
