import { Test, TestingModule } from '@nestjs/testing';
import { BudgetsService } from './budgets.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('BudgetsService', () => {
  let service: BudgetsService;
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
        BudgetsService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<BudgetsService>(BudgetsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createBudget', () => {
    it('should throw ConflictException if budget already exists for that month', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { id: 'existing-budget-id' },
                }),
              }),
            }),
          }),
        }),
      });

      await expect(
        service.createBudget('user-1', {
          categoryId: 'cat-1',
          limitAmount: 500,
          monthYear: '2026-08',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('deleteBudget', () => {
    it('should throw ForbiddenException if deleting another user budget', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: { id: 'b-1', user_id: 'other-user' },
              error: null,
            }),
          }),
        }),
      });

      await expect(service.deleteBudget('user-1', 'b-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
