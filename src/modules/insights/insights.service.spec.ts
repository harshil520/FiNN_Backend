import { Test, TestingModule } from '@nestjs/testing';
import { InsightsService } from './insights.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';

describe('InsightsService', () => {
  let service: InsightsService;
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
        InsightsService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<InsightsService>(InsightsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const chain = (data) => {
    const api: any = {
      select: jest.fn(() => api),
      eq: jest.fn(() => api),
      gte: jest.fn(() => api),
      lte: jest.fn().mockResolvedValue({ data, error: null }),
    };
    return api;
  };

  describe('getSavingsRate', () => {
    it('should compute current-month rate from income minus expenses and recurrences', async () => {
      mockAdminClient.from
        .mockReturnValueOnce(chain([{ amount: 4000 }]))
        .mockReturnValueOnce(chain([{ amount: 1000 }]))
        .mockReturnValueOnce(chain([{ amount: 200 }]));

      const res = await service.getSavingsRate('user-1');
      expect(res.totalIncome).toBe(4000);
      expect(res.totalExpense).toBe(1200);
      expect(res.totalSaved).toBe(2800);
      expect(res.rate).toBe(70);
    });
  });
});
