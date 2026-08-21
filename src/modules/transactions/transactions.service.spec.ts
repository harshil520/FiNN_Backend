import { Test, TestingModule } from '@nestjs/testing';
import { TransactionsService } from './transactions.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { PaymentMode, TransactionType } from './dto/create-transaction.dto';

describe('TransactionsService', () => {
  let service: TransactionsService;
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
        TransactionsService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
      ],
    }).compile();

    service = module.get<TransactionsService>(TransactionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createTransaction', () => {
    it('should create an income transaction and add to balance', async () => {
      mockAdminClient.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'tx-1',
                user_id: 'user-1',
                amount: 500,
                type: 'income',
                category_id: 'cat-1',
                date: '2026-08-21T00:00:00Z',
                payment_mode: 'UPI',
                status: 'PAID',
              },
              error: null,
            }),
          }),
        }),
      });

      const res = await service.createTransaction('user-1', {
        amount: 500,
        type: TransactionType.INCOME,
        categoryId: 'cat-1',
        date: '2026-08-21T00:00:00Z',
        paymentMode: PaymentMode.UPI,
      });

      expect(res.id).toBe('tx-1');
      expect(res.amount).toBe(500);
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        500,
        '2026-08-21T00:00:00Z',
        undefined,
      );
    });

    it('should create an expense transaction and subtract from balance', async () => {
      mockAdminClient.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'tx-2',
                user_id: 'user-1',
                amount: 150,
                type: 'expense',
                category_id: 'cat-1',
                date: '2026-08-21T00:00:00Z',
                payment_mode: 'Cash',
                status: 'PAID',
              },
              error: null,
            }),
          }),
        }),
      });

      const res = await service.createTransaction('user-1', {
        amount: 150,
        type: TransactionType.EXPENSE,
        categoryId: 'cat-1',
        date: '2026-08-21T00:00:00Z',
        paymentMode: PaymentMode.CASH,
      });

      expect(res.id).toBe('tx-2');
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        -150,
        '2026-08-21T00:00:00Z',
        undefined,
      );
    });
  });

  describe('getTransaction', () => {
    it('should throw ForbiddenException if transaction belongs to another user', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: { id: 'tx-1', user_id: 'other-user' },
              error: null,
            }),
          }),
        }),
      });

      await expect(service.getTransaction('user-1', 'tx-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
