import { Test, TestingModule } from '@nestjs/testing';
import { BalanceService } from './balance.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';

describe('BalanceService', () => {
  let service: BalanceService;
  let supabaseService: Partial<SupabaseService>;

  const mockAdminClient = {
    from: jest.fn(),
    rpc: jest.fn(),
  };

  beforeEach(async () => {
    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BalanceService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<BalanceService>(BalanceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getBalance', () => {
    it('should return balance for user', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                available_balance: 5000.5,
                total_saving_amount: 1500,
                last_updated: '2026-08-21T00:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      });

      const res = await service.getBalance('user-1');
      expect(res.availableBalance).toBe(5000.5);
      expect(res.totalSavingAmount).toBe(1500);
    });

    it('should return zero balance if not found', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: null,
              error: { code: 'PGRST116' },
            }),
          }),
        }),
      });

      const res = await service.getBalance('user-1');
      expect(res.availableBalance).toBe(0);
      expect(res.totalSavingAmount).toBe(0);
    });
  });

  describe('updateBalance', () => {
    it('should invoke update_user_balance RPC', async () => {
      mockAdminClient.rpc.mockResolvedValue({ error: null });

      await service.updateBalance('user-1', 250, '2026-08-21T10:00:00Z');
      expect(mockAdminClient.rpc).toHaveBeenCalledWith('update_user_balance', {
        p_user_id: 'user-1',
        p_amount_change: 250,
        p_date: '2026-08-21T10:00:00Z',
      });
    });
  });
});
