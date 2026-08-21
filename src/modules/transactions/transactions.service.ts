import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { CreateTransactionDto, TransactionType } from './dto/create-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { TransactionQueryDto } from './dto/transaction-query.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import Decimal from 'decimal.js';

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async listTransactions(userId: string, query: TransactionQueryDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    let qb = client
      .from('transactions_raw')
      .select('*, category:categories(*)', { count: 'exact' })
      .eq('user_id', userId);

    if (query.type) {
      qb = qb.eq('type', query.type);
    }
    if (query.categoryId) {
      qb = qb.eq('category_id', query.categoryId);
    }
    if (query.paymentMode) {
      qb = qb.eq('payment_mode', query.paymentMode);
    }
    if (query.status) {
      qb = qb.eq('status', query.status);
    }
    if (query.startDate) {
      qb = qb.gte('date', query.startDate);
    }
    if (query.endDate) {
      qb = qb.lte('date', query.endDate);
    }
    if (query.search) {
      qb = qb.ilike('notes', `%${query.search}%`);
    }

    const sortField = query.sortBy || 'date';
    const isAscending = (query.sortOrder || 'DESC').toUpperCase() === 'ASC';
    qb = qb.order(sortField, { ascending: isAscending });

    const page = query.page || 1;
    const limit = query.limit || 20;
    const offset = query.offset;

    qb = qb.range(offset, offset + limit - 1);

    const { data, error, count } = await qb;

    if (error) {
      this.logger.error(`Failed to list transactions: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch transactions',
      });
    }

    const total = count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      data: (data || []).map((t) => this.mapTransaction(t)),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async getTransaction(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('transactions_raw')
      .select('*, category:categories(*)')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Transaction not found',
      });
    }

    if (data.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this transaction',
      });
    }

    return this.mapTransaction(data);
  }

  async createTransaction(userId: string, dto: CreateTransactionDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('transactions_raw')
      .insert([
        {
          user_id: userId,
          amount: dto.amount,
          type: dto.type,
          category_id: dto.categoryId,
          date: dto.date,
          notes: dto.notes || null,
          payment_mode: dto.paymentMode,
          status: dto.status || 'PAID',
          loan_id: dto.loanId || null,
        },
      ])
      .select('*, category:categories(*)')
      .single();

    if (error || !data) {
      this.logger.error(`Error creating transaction: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Failed to create transaction',
      });
    }

    // Atomic balance update
    if (dto.status !== 'PENDING') {
      const amountChange = dto.type === TransactionType.INCOME ? dto.amount : -dto.amount;
      await this.balanceService.updateBalance(userId, amountChange, dto.date, token);
    }

    return this.mapTransaction(data);
  }

  async updateTransaction(userId: string, id: string, dto: UpdateTransactionDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: existing, error: fetchError } = await client
      .from('transactions_raw')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Transaction not found',
      });
    }

    if (existing.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this transaction',
      });
    }

    const updates: Record<string, any> = {};
    if (dto.amount !== undefined) updates.amount = dto.amount;
    if (dto.type !== undefined) updates.type = dto.type;
    if (dto.categoryId !== undefined) updates.category_id = dto.categoryId;
    if (dto.date !== undefined) updates.date = dto.date;
    if (dto.notes !== undefined) updates.notes = dto.notes;
    if (dto.paymentMode !== undefined) updates.payment_mode = dto.paymentMode;
    if (dto.status !== undefined) updates.status = dto.status;
    if (dto.loanId !== undefined) updates.loan_id = dto.loanId;

    const { data: updated, error: updateError } = await client
      .from('transactions_raw')
      .update(updates)
      .eq('id', id)
      .select('*, category:categories(*)')
      .single();

    if (updateError || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update transaction',
      });
    }

    // Balance recalculation if amount or type changed
    const oldStatus = existing.status;
    const newStatus = updated.status;
    const oldEffect = oldStatus === 'PAID'
      ? (existing.type === 'income' ? new Decimal(existing.amount) : new Decimal(existing.amount).neg())
      : new Decimal(0);
    const newEffect = newStatus === 'PAID'
      ? (updated.type === 'income' ? new Decimal(updated.amount) : new Decimal(updated.amount).neg())
      : new Decimal(0);

    const diff = newEffect.minus(oldEffect).toNumber();
    if (diff !== 0) {
      await this.balanceService.updateBalance(userId, diff, updated.date, token);
    }

    return this.mapTransaction(updated);
  }

  async deleteTransaction(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: existing, error: fetchError } = await client
      .from('transactions_raw')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Transaction not found',
      });
    }

    if (existing.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this transaction',
      });
    }

    const { error: deleteError } = await client
      .from('transactions_raw')
      .delete()
      .eq('id', id);

    if (deleteError) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete transaction',
      });
    }

    // Revert balance effect
    if (existing.status === 'PAID') {
      const rollbackAmount = existing.type === 'income' ? -existing.amount : existing.amount;
      await this.balanceService.updateBalance(userId, rollbackAmount, new Date(), token);
    }

    return { message: 'Transaction deleted successfully' };
  }

  private mapTransaction(raw: any) {
    return {
      id: raw.id,
      userId: raw.user_id,
      amount: Number(raw.amount),
      type: raw.type,
      categoryId: raw.category_id,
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
      date: raw.date,
      notes: raw.notes || null,
      paymentMode: raw.payment_mode,
      status: raw.status,
      loanId: raw.loan_id || null,
    };
  }
}
