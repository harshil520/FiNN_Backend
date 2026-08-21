import { Test, TestingModule } from '@nestjs/testing';
import { AssetsService } from './assets.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { LoansService } from '../loans/loans.service';
import { AssetType } from './dto/create-asset.dto';

describe('AssetsService', () => {
  let service: AssetsService;
  let supabaseService: Partial<SupabaseService>;
  let balanceService: Partial<BalanceService>;
  let loansService: Partial<LoansService>;

  const mockAdminClient = {
    from: jest.fn(),
  };

  beforeEach(async () => {
    balanceService = {
      updateBalance: jest.fn().mockResolvedValue(undefined),
    };

    loansService = {
      getLoanSummary: jest.fn().mockResolvedValue({ totalOwed: 5000 }),
    };

    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssetsService,
        { provide: SupabaseService, useValue: supabaseService },
        { provide: BalanceService, useValue: balanceService },
        { provide: LoansService, useValue: loansService },
      ],
    }).compile();

    service = module.get<AssetsService>(AssetsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createAsset', () => {
    it('should create asset and deduct balance if source is new', async () => {
      mockAdminClient.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'asset-1',
                user_id: 'user-1',
                name: 'Gold Ring',
                type: 'Other',
                value: 800,
              },
              error: null,
            }),
          }),
        }),
      });

      const res = await service.createAsset('user-1', {
        name: 'Gold Ring',
        type: AssetType.OTHER,
        value: 800,
        source: 'new',
      });

      expect(res.id).toBe('asset-1');
      expect(balanceService.updateBalance).toHaveBeenCalledWith(
        'user-1',
        -800,
        expect.any(Date),
        undefined,
      );
    });
  });
});
