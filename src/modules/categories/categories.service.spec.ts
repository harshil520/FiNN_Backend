import { Test, TestingModule } from '@nestjs/testing';
import { CategoriesService } from './categories.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TransactionType } from './dto/create-category.dto';

describe('CategoriesService', () => {
  let service: CategoriesService;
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
        CategoriesService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listCategories', () => {
    it('should return global and user categories', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          or: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                { id: 'cat-1', name: 'Food', icon: 'Utensils', color: 'red', type: 'expense', user_id: null },
                { id: 'cat-2', name: 'Side Hustle', icon: 'Briefcase', color: 'green', type: 'income', user_id: 'user-1' },
              ],
              error: null,
            }),
          }),
        }),
      });

      const res = await service.listCategories('user-1');
      expect(res.length).toBe(2);
      expect(res[0].isGlobal).toBe(true);
      expect(res[1].isGlobal).toBe(false);
    });
  });

  describe('updateCategory', () => {
    it('should forbid updating global categories', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: { id: 'cat-1', user_id: null, name: 'Food' },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.updateCategory('user-1', 'cat-1', { name: 'Food & Drinks' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid updating other user categories', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: { id: 'cat-2', user_id: 'other-user', name: 'Custom' },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.updateCategory('user-1', 'cat-2', { name: 'New Name' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
