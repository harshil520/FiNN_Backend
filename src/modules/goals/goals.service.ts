import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalTransactionDto } from './dto/goal-transaction.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import Decimal from 'decimal.js';

@Injectable()
export class GoalsService {
  private readonly logger = new Logger(GoalsService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async listGoals(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('financial_goals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      this.logger.error(`Error listing goals: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch financial goals',
      });
    }

    return (data || []).map((g) => this.mapGoal(g));
  }

  async getGoal(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('financial_goals')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Financial goal not found',
      });
    }

    if (data.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this goal',
      });
    }

    return this.mapGoal(data);
  }

  async createGoal(userId: string, dto: CreateGoalDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const initialAmount = dto.currentAmount || 0;

    const { data, error } = await client
      .from('financial_goals')
      .insert([
        {
          user_id: userId,
          name: dto.name,
          target_amount: dto.targetAmount,
          current_amount: initialAmount,
          target_date: dto.targetDate || null,
          progress_color: dto.progressColor || 'emerald',
        },
      ])
      .select()
      .single();

    if (error || !data) {
      this.logger.error(`Error creating goal: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create goal',
      });
    }

    if (initialAmount > 0) {
      await this.balanceService.updateBalance(userId, -initialAmount, new Date(), token);
      await client.from('savings_ledger_raw').insert([
        {
          user_id: userId,
          goal_id: data.id,
          amount: initialAmount,
          type: 'CONTRIBUTION',
          is_emergency_fund: false,
          date: new Date().toISOString(),
          notes: 'Initial goal allocation',
        },
      ]);
    }

    return this.mapGoal(data);
  }

  async updateGoal(userId: string, id: string, dto: UpdateGoalDto, token?: string) {
    await this.getGoal(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.targetAmount !== undefined) updates.target_amount = dto.targetAmount;
    if (dto.targetDate !== undefined) updates.target_date = dto.targetDate;
    if (dto.progressColor !== undefined) updates.progress_color = dto.progressColor;

    const { data: updated, error } = await client
      .from('financial_goals')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update goal',
      });
    }

    return this.mapGoal(updated);
  }

  async contribute(userId: string, id: string, dto: GoalTransactionDto, token?: string) {
    const existing = await this.getGoal(userId, id, token);
    const client = this.supabaseService.getClient(token);
    const date = dto.date || new Date().toISOString();

    const newCurrentAmount = new Decimal(existing.currentAmount).plus(dto.amount).toNumber();

    // 1. Update goal amount
    const { data: updated, error: goalError } = await client
      .from('financial_goals')
      .update({
        current_amount: newCurrentAmount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (goalError || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to record contribution on goal',
      });
    }

    // 2. Insert into savings ledger
    await client.from('savings_ledger_raw').insert([
      {
        user_id: userId,
        goal_id: id,
        amount: dto.amount,
        type: 'CONTRIBUTION',
        is_emergency_fund: false,
        date,
        notes: dto.notes || null,
      },
    ]);

    // 3. Deduct from available balance
    await this.balanceService.updateBalance(userId, -dto.amount, date, token);

    return this.mapGoal(updated);
  }

  async withdraw(userId: string, id: string, dto: GoalTransactionDto, token?: string) {
    const existing = await this.getGoal(userId, id, token);
    const client = this.supabaseService.getClient(token);

    if (existing.currentAmount < dto.amount) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: `Insufficient goal savings. Available: ${existing.currentAmount}`,
      });
    }

    const date = dto.date || new Date().toISOString();
    const newCurrentAmount = new Decimal(existing.currentAmount).minus(dto.amount).toNumber();

    // 1. Update goal amount
    const { data: updated, error: goalError } = await client
      .from('financial_goals')
      .update({
        current_amount: newCurrentAmount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (goalError || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to record withdrawal on goal',
      });
    }

    // 2. Insert into savings ledger
    await client.from('savings_ledger_raw').insert([
      {
        user_id: userId,
        goal_id: id,
        amount: dto.amount,
        type: 'WITHDRAWAL',
        is_emergency_fund: false,
        date,
        notes: dto.notes || null,
      },
    ]);

    // 3. Add back to available balance
    await this.balanceService.updateBalance(userId, dto.amount, date, token);

    return this.mapGoal(updated);
  }

  async deleteGoal(userId: string, id: string, token?: string) {
    const existing = await this.getGoal(userId, id, token);
    const client = this.supabaseService.getClient(token);

    // If goal had saved money, refund it to available balance
    if (existing.currentAmount > 0) {
      await this.balanceService.updateBalance(userId, existing.currentAmount, new Date(), token);
    }

    const { error } = await client
      .from('financial_goals')
      .delete()
      .eq('id', id);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete financial goal',
      });
    }

    return {
      message: 'Goal deleted successfully',
      refundedAmount: existing.currentAmount,
    };
  }

  private mapGoal(raw: any) {
    const target = Number(raw.target_amount || 0);
    const current = Number(raw.current_amount || 0);
    const percentage = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;

    return {
      id: raw.id,
      userId: raw.user_id,
      name: raw.name,
      targetAmount: target,
      currentAmount: current,
      remainingAmount: Math.max(0, target - current),
      percentage,
      isAchieved: current >= target,
      targetDate: raw.target_date || null,
      progressColor: raw.progress_color || 'emerald',
      createdAt: raw.created_at,
      updatedAt: raw.updated_at || raw.created_at,
    };
  }
}
