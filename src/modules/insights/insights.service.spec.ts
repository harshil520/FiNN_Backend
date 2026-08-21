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

  describe('getSavingsRate', () => {
    it('should compute rate from income and ledger', async () => {
      // Mock income transactions
      mockAdminClient.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                gte: jest.fn().mockReturnValue({
                  lte: jest.fn().mockResolvedValue({
                    data: [{ amount: 4000 }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      // Mock savings ledger entries
      mockAdminClient.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            gte: jest.fn().mockReturnValue({
              lte: jest.fn().mockResolvedValue({
                data: [
                  { amount: 1200, type: 'CONTRIBUTION' },
                  { amount: 200, type: 'WITHDRAWAL' },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const res = await service.getSavingsRate('user-1');
      expect(res.totalIncome).toBe(4000);
      expect(res.totalSaved).toBe(1000);
      expect(res.rate).toBe(25);
    });
  });
});
