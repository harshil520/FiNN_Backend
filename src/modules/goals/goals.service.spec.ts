import { Test, TestingModule } from '@nestjs/testing';
import { GoalsService } from './goals.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { BadRequestException } from '@nestjs/common';

describe('GoalsService', () => {
  let service: GoalsService;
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
        GoalsService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
      ],
    }).compile();

    service = module.get<GoalsService>(GoalsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('contribute', () => {
    it('should add funds to goal and deduct from balance', async () => {
      // Mock getGoal
      mockAdminClient.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'goal-1',
                user_id: 'user-1',
                name: 'Emergency',
                target_amount: 1000,
                current_amount: 200,
              },
              error: null,
            }),
          }),
        }),
      });

      // Mock update
      mockAdminClient.from.mockReturnValueOnce({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: {
                  id: 'goal-1',
                  user_id: 'user-1',
                  name: 'Emergency',
                  target_amount: 1000,
                  current_amount: 300,
                },
                error: null,
              }),
            }),
          }),
        }),
      });

      // Mock ledger insert
      mockAdminClient.from.mockReturnValueOnce({
        insert: jest.fn().mockResolvedValue({ error: null }),
      });

      const res = await service.contribute('user-1', 'goal-1', {
        amount: 100,
        date: '2026-08-21T00:00:00Z',
      });

      expect(res.currentAmount).toBe(300);
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        -100,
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
                id: 'goal-1',
                user_id: 'user-1',
                name: 'Emergency',
                target_amount: 1000,
                current_amount: 50,
              },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.withdraw('user-1', 'goal-1', { amount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
