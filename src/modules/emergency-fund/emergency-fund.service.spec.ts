import { Test, TestingModule } from '@nestjs/testing';
import { EmergencyFundService } from './emergency-fund.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { BadRequestException } from '@nestjs/common';

describe('EmergencyFundService', () => {
  let service: EmergencyFundService;
  let supabaseService: Partial<SupabaseService>;
  let balanceService: Partial<BalanceService>;

  const mockAdminClient = {
    from: jest.fn(),
  };

  beforeEach(async () => {
    balanceService = {
      updateBalance: jest.fn().mockResolvedValue(undefined),
    };

    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmergencyFundService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
      ],
    }).compile();

    service = module.get<EmergencyFundService>(EmergencyFundService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('contribute', () => {
    it('should add funds to emergency reserve and deduct from balance', async () => {
      // Mock getFund
      mockAdminClient.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                user_id: 'user-1',
                current_amount: 500,
                target_amount: 2000,
              },
              error: null,
            }),
          }),
        }),
      });

      // Mock upsert
      mockAdminClient.from.mockReturnValueOnce({
        upsert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                user_id: 'user-1',
                current_amount: 800,
                target_amount: 2000,
              },
              error: null,
            }),
          }),
        }),
      });

      // Mock ledger insert
      mockAdminClient.from.mockReturnValueOnce({
        insert: jest.fn().mockResolvedValue({ error: null }),
      });

      const res = await service.contribute('user-1', {
        amount: 300,
        date: '2026-08-21T00:00:00Z',
      });

      expect(res.currentAmount).toBe(800);
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        -300,
        '2026-08-21T00:00:00Z',
        undefined,
      );
    });
  });

  describe('withdraw', () => {
    it('should throw BadRequestException on over-withdrawal', async () => {
      mockAdminClient.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                user_id: 'user-1',
                current_amount: 100,
                target_amount: 2000,
              },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.withdraw('user-1', { amount: 500 }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
