import { Test, TestingModule } from '@nestjs/testing';
import { LoansService } from './loans.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { InterestFrequency, LoanDirection, LoanMode, LoanStatus } from './dto/create-loan.dto';

describe('LoansService', () => {
  let service: LoansService;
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
        LoansService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
      ],
    }).compile();

    service = module.get<LoansService>(LoansService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createLoan', () => {
    it('should create Borrowed loan and add principal to balance', async () => {
      mockAdminClient.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'loan-1',
                user_id: 'user-1',
                person_name: 'David',
                direction: 'Borrowed',
                loan_mode: 'AMORTIZED',
                principal_amount: 10000,
                interest_rate: 5,
                interest_frequency: 'Monthly',
                start_date: '2026-08-01T00:00:00Z',
                status: 'Active',
                payments: [],
              },
              error: null,
            }),
          }),
        }),
      });

      const res = await service.createLoan('user-1', {
        personName: 'David',
        direction: LoanDirection.BORROWED,
        loanMode: LoanMode.AMORTIZED,
        principalAmount: 10000,
        interestRate: 5,
        interestFrequency: InterestFrequency.MONTHLY,
        startDate: '2026-08-01T00:00:00Z',
      });

      expect(res.id).toBe('loan-1');
      expect(res.principalOutstanding).toBe(10000);
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        10000,
        '2026-08-01T00:00:00Z',
        undefined,
      );
    });
  });
});
