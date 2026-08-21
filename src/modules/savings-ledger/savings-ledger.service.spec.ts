import { Test, TestingModule } from '@nestjs/testing';
import { SavingsLedgerService } from './savings-ledger.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';

describe('SavingsLedgerService', () => {
  let service: SavingsLedgerService;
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
        SavingsLedgerService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<SavingsLedgerService>(SavingsLedgerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listEntries', () => {
    it('should return mapped ledger list', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                {
                  id: 'led-1',
                  user_id: 'user-1',
                  amount: 250,
                  type: 'CONTRIBUTION',
                  is_emergency_fund: false,
                  date: '2026-08-21T00:00:00Z',
                  goal: { name: 'Vacation' },
                },
              ],
              error: null,
            }),
          }),
        }),
      });

      const res = await service.listEntries('user-1');
      expect(res.length).toBe(1);
      expect(res[0].goalName).toBe('Vacation');
      expect(res[0].amount).toBe(250);
    });
  });
});
