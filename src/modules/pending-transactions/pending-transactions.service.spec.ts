import { Test, TestingModule } from '@nestjs/testing';
import { PendingTransactionsService } from './pending-transactions.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { TransactionType } from '../transactions/dto/create-transaction.dto';

describe('PendingTransactionsService', () => {
  let service: PendingTransactionsService;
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
        PendingTransactionsService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
      ],
    }).compile();

    service = module.get<PendingTransactionsService>(PendingTransactionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createPending', () => {
    it('should create pending transactions batch', async () => {
      mockAdminClient.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({
            data: [
              {
                id: 'p-1',
                user_id: 'user-1',
                amount: 50,
                type: 'income',
                person_name: 'Bob',
                status: 'PENDING',
                date: '2026-08-21T00:00:00Z',
              },
            ],
            error: null,
          }),
        }),
      });

      const res = await service.createPending('user-1', {
        transactions: [
          {
            amount: 50,
            type: TransactionType.INCOME,
            personName: 'Bob',
            date: '2026-08-21T00:00:00Z',
          },
        ],
      });

      expect(res.length).toBe(1);
      expect(res[0].personName).toBe('Bob');
    });
  });
});
