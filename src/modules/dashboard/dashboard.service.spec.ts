import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let supabaseService: Partial<SupabaseService>;
  let balanceService: Partial<BalanceService>;

  const mockAdminClient = {
    rpc: jest.fn(),
    from: jest.fn(),
  };

  beforeEach(async () => {
    balanceService = {
      getBalance: jest.fn().mockResolvedValue({ availableBalance: 1000, totalSavingAmount: 500 }),
    };

    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
        { provide: SubscriptionsService, useValue: { processDueSubscriptions: jest.fn().mockResolvedValue([]) } },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getMonthlyCashflow', () => {
    it('should query RPC get_monthly_cashflow', async () => {
      mockAdminClient.rpc.mockResolvedValue({
        data: [{ total_income: 3000, total_expense: 1200 }],
        error: null,
      });
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        gte: jest.fn().mockReturnThis(),
        lte: jest.fn().mockResolvedValue({ data: [{ amount: 300 }], error: null }),
      });

      const res = await service.getMonthlyCashflow('user-1', { month: '2026-08' });
      expect(res.totalIncome).toBe(3000);
      expect(res.totalExpense).toBe(1500);
      expect(res.netBalance).toBe(1500);
    });
  });
});
