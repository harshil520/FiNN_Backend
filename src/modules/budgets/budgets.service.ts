import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { BudgetQueryDto } from './dto/budget-query.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { startOfMonth, endOfMonth, parseISO, format } from 'date-fns';

@Injectable()
export class BudgetsService {
  private readonly logger = new Logger(BudgetsService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async listBudgets(userId: string, query: BudgetQueryDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    let qb = client
      .from('budgets')
      .select('*, category:categories(*)')
      .eq('user_id', userId);

    if (query.month) {
      qb = qb.eq('month_year', query.month);
    }

    const { data: budgets, error } = await qb.order('created_at', { ascending: false });

    if (error) {
      this.logger.error(`Error listing budgets: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch budgets',
      });
    }

    // Compute spent for each budget in its respective month
    const enrichedBudgets = await Promise.all(
      (budgets || []).map(async (b) => {
        const spent = await this.calculateSpent(userId, b.category_id, b.month_year, token);
        return this.mapBudget(b, spent);
      }),
    );

    return enrichedBudgets;
  }

  async createBudget(userId: string, dto: CreateBudgetDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    // Check if budget for category & month already exists
    const { data: existing } = await client
      .from('budgets')
      .select('id')
      .eq('user_id', userId)
      .eq('category_id', dto.categoryId)
      .eq('month_year', dto.monthYear)
      .maybeSingle();

    if (existing) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: `A budget already exists for this category in ${dto.monthYear}`,
      });
    }

    const { data, error } = await client
      .from('budgets')
      .insert([
        {
          user_id: userId,
          category_id: dto.categoryId,
          limit_amount: dto.limitAmount,
          month_year: dto.monthYear,
        },
      ])
      .select('*, category:categories(*)')
      .single();

    if (error || !data) {
      this.logger.error(`Error creating budget: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create budget',
      });
    }

    const spent = await this.calculateSpent(userId, data.category_id, data.month_year, token);
    return this.mapBudget(data, spent);
  }

  async updateBudget(userId: string, id: string, dto: UpdateBudgetDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: existing, error: fetchError } = await client
      .from('budgets')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Budget not found',
      });
    }

    if (existing.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this budget',
      });
    }

    const { data: updated, error: updateError } = await client
      .from('budgets')
      .update({
        limit_amount: dto.limitAmount,
      })
      .eq('id', id)
      .select('*, category:categories(*)')
      .single();

    if (updateError || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update budget',
      });
    }

    // Increment edit count via RPC
    try {
      await client.rpc('increment_budget_edit_count', {
        p_budget_id: id,
      });
    } catch (rpcErr: any) {
      this.logger.warn(`Could not increment edit count for budget ${id}: ${rpcErr.message}`);
    }

    const spent = await this.calculateSpent(userId, updated.category_id, updated.month_year, token);
    return this.mapBudget(updated, spent);
  }

  async deleteBudget(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: existing, error: fetchError } = await client
      .from('budgets')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Budget not found',
      });
    }

    if (existing.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this budget',
      });
    }

    const { error: deleteError } = await client
      .from('budgets')
      .delete()
      .eq('id', id);

    if (deleteError) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete budget',
      });
    }

    return { message: 'Budget deleted successfully' };
  }

  private async calculateSpent(userId: string, categoryId: string, monthYear: string, token?: string): Promise<number> {
    const [year, month] = monthYear.split('-').map(Number);
    const date = new Date(year, month - 1, 1);
    const monthStart = startOfMonth(date).toISOString();
    const monthEnd = endOfMonth(date).toISOString();
    const client = this.supabaseService.getClient(token);

    const { data, error } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('category_id', categoryId)
      .eq('type', 'expense')
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    if (error || !data) return 0;

    return data.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  private mapBudget(raw: any, spent: number = 0) {
    const limit = Number(raw.limit_amount);
    const percentage = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;

    return {
      id: raw.id,
      userId: raw.user_id,
      categoryId: raw.category_id,
      month: raw.month_year,
      limit,
      spent,
      remaining: Math.max(0, limit - spent),
      percentage,
      isExceeded: spent > limit,
      editCount: raw.edit_count || 0,
      category: raw.category
        ? {
            id: raw.category.id,
            name: raw.category.name,
            icon: raw.category.icon,
            color: raw.category.color,
            type: raw.category.type,
            subCategories: raw.category.sub_categories,
          }
        : null,
      createdAt: raw.created_at,
    };
  }
}
