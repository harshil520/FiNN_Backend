import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

describe('AuthService', () => {
  let service: AuthService;
  let supabaseService: Partial<SupabaseService>;

  const mockSupabaseClient = {
    auth: {
      signInWithOtp: jest.fn(),
      verifyOtp: jest.fn(),
      refreshSession: jest.fn(),
      admin: {
        signOut: jest.fn(),
      },
    },
  };

  const mockAdminClient = {
    from: jest.fn().mockReturnValue({
      update: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ error: null }),
      }),
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              username: 'testuser',
              display_name: 'Test User',
              is_activated: true,
            },
            error: null,
          }),
        }),
      }),
    }),
  };

  beforeEach(async () => {
    supabaseService = {
      getClient: jest.fn().mockReturnValue(mockSupabaseClient as any),
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendOtp', () => {
    it('should successfully request OTP', async () => {
      mockSupabaseClient.auth.signInWithOtp.mockResolvedValue({ error: null });

      const res = await service.sendOtp({ email: 'test@example.com' });
      expect(res.email).toBe('test@example.com');
      expect(mockSupabaseClient.auth.signInWithOtp).toHaveBeenCalledWith({
        email: 'test@example.com',
        options: { shouldCreateUser: true },
      });
    });

    it('should throw BadRequestException if supabase returns error', async () => {
      mockSupabaseClient.auth.signInWithOtp.mockResolvedValue({
        error: { message: 'Rate limit exceeded' },
      });

      await expect(service.sendOtp({ email: 'test@example.com' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('verifyOtp', () => {
    it('should verify OTP and return user and session', async () => {
      mockSupabaseClient.auth.verifyOtp.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com', role: 'authenticated' },
          session: {
            access_token: 'access_token_123',
            refresh_token: 'refresh_token_123',
            expires_in: 3600,
            token_type: 'bearer',
          },
        },
        error: null,
      });

      const res = await service.verifyOtp({
        email: 'test@example.com',
        token: '123456',
      });

      expect(res.user.id).toBe('user-123');
      expect(res.session.accessToken).toBe('access_token_123');
    });

    it('should throw UnauthorizedException on invalid OTP', async () => {
      mockSupabaseClient.auth.verifyOtp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Token has expired' },
      });

      await expect(
        service.verifyOtp({ email: 'test@example.com', token: '000000' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getMe', () => {
    it('should return profile for user', async () => {
      const res = await service.getMe('user-123');
      expect(res.userId).toBe('user-123');
      expect(res.profile?.username).toBe('testuser');
    });
  });
});
