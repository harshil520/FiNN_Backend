import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { NotFoundException, ConflictException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let supabaseService: Partial<SupabaseService>;

  const mockAdminClient = {
    from: jest.fn(),
  };

  beforeEach(async () => {
    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: SupabaseService, useValue: supabaseService },
        {
          provide: BalanceService,
          useValue: {
            getBalance: jest.fn().mockResolvedValue({ availableBalance: 14250, totalSavingAmount: 500 }),
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getProfile', () => {
    it('should return mapped user profile', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'u-1',
                username: 'alex',
                display_name: 'Alex',
                first_name: 'Alex',
                last_name: 'M',
                avatar_url: null,
                is_activated: true,
                updated_at: '2026-08-21T00:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      });

      const profile = await service.getProfile('u-1');
      expect(profile.id).toBe('u-1');
      expect(profile.username).toBe('alex');
      expect(profile.displayName).toBe('Alex');
      expect(profile.availableBalance).toBe(14250);
    });

    it('should throw NotFoundException if profile does not exist', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: null,
              error: { message: 'Not found' },
            }),
          }),
        }),
      });

      await expect(service.getProfile('u-none')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    it('should throw ConflictException if username is already taken', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          ilike: jest.fn().mockReturnValue({
            neq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({
                data: { id: 'other-user' },
              }),
            }),
          }),
        }),
      });

      await expect(
        service.updateProfile('u-1', { username: 'taken_user' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
