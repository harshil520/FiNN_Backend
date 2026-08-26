import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import {
  CreatePendingTransactionsDto,
  PendingTransactionStatus,
} from './dto/create-pending-transaction.dto';
import { UpdatePendingTransactionDto } from './dto/update-pending-transaction.dto';
import { SettlePendingDto } from './dto/settle-pending.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import Decimal from 'decimal.js';
import { randomUUID } from 'crypto';

@Injectable()
export class PendingTransactionsService {
  private readonly logger = new Logger(PendingTransactionsService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async listPending(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('pending_transactions')
      .select('*')
      .or(`user_id.eq.${userId},recipient_user_id.eq.${userId}`)
      .order('date', { ascending: false });

    if (error) {
      this.logger.error(`Error listing pending transactions for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch pending transactions',
      });
    }

    return (data || []).map((t) => this.mapPending(t));
  }

  async getPending(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('pending_transactions')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pending transaction not found',
      });
    }

    if (data.user_id !== userId && data.recipient_user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this pending transaction',
      });
    }

    return this.mapPending(data);
  }

  async createPending(userId: string, dto: CreatePendingTransactionsDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const toInsert = dto.transactions.map((t) => ({
      user_id: userId,
      amount: t.amount,
      type: t.type,
      date: t.date,
      notes: t.notes || null,
      payment_mode: t.paymentMode || 'UPI',
      status: t.status || 'PENDING',
      person_name: t.personName,
      recipient_user_id: t.recipientUserId || null,
      split_group_id: t.splitGroupId || null,
      parent_id: t.parentId || null,
      idempotency_key: t.idempotencyKey || null,
    }));

    const { data, error } = await client
      .from('pending_transactions')
      .insert(toInsert)
      .select();

    if (error || !data) {
      this.logger.error(`Error creating pending transactions: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create pending transactions',
      });
    }

    return data.map((t) => this.mapPending(t));
  }

  async updatePending(userId: string, id: string, dto: UpdatePendingTransactionDto, token?: string) {
    await this.getPending(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {};
    if (dto.amount !== undefined) updates.amount = dto.amount;
    if (dto.type !== undefined) updates.type = dto.type;
    if (dto.personName !== undefined) updates.person_name = dto.personName;
    if (dto.date !== undefined) updates.date = dto.date;
    if (dto.paymentMode !== undefined) updates.payment_mode = dto.paymentMode;
    if (dto.status !== undefined) updates.status = dto.status;
    if (dto.notes !== undefined) updates.notes = dto.notes;
    if (dto.recipientUserId !== undefined) updates.recipient_user_id = dto.recipientUserId;

    const { data: updated, error } = await client
      .from('pending_transactions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to update pending transaction',
      });
    }

    return this.mapPending(updated);
  }

  async deletePending(userId: string, id: string, token?: string) {
    const existing = await this.getPending(userId, id, token);
    const client = this.supabaseService.getClient(token);

    if (existing.userId !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Only the creator can delete this pending transaction',
      });
    }

    const { error } = await client
      .from('pending_transactions')
      .delete()
      .eq('id', id);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete pending transaction',
      });
    }

    return { message: 'Pending transaction deleted successfully' };
  }

  async deleteSplitGroup(userId: string, groupId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { error } = await client
      .from('pending_transactions')
      .delete()
      .eq('split_group_id', groupId)
      .eq('user_id', userId);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete split group',
      });
    }

    return { message: 'Split group deleted successfully' };
  }

  async settlePayment(userId: string, id: string, dto: SettlePendingDto, token?: string) {
    const item = await this.getPending(userId, id, token);
    const client = this.supabaseService.getClient(token);
    const date = dto.paymentDate || new Date().toISOString();

    if (item.parentId) {
      throw new BadRequestException({
        code: ErrorCode.INVALID_STATE,
        message: 'Settle the original debt, not a payment record',
      });
    }

    if (item.status === PendingTransactionStatus.PAID) {
      throw new BadRequestException({
        code: ErrorCode.INVALID_STATE,
        message: 'This item is already fully settled',
      });
    }

    const remainingDue = new Decimal(item.amount);
    const payAmount = new Decimal(dto.amount);
    if (payAmount.gt(remainingDue)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Settlement amount cannot exceed the remaining due',
      });
    }

    const isFullyPaid = remainingDue.minus(payAmount).lte(0.009);
    const newStatus = isFullyPaid
      ? PendingTransactionStatus.PAID
      : PendingTransactionStatus.PARTIAL_PAID;
    const remaining = isFullyPaid ? 0 : remainingDue.minus(payAmount).toNumber();

    const { data: child, error: childError } = await client
      .from('pending_transactions')
      .insert([
        {
          user_id: userId,
          amount: payAmount.toNumber(),
          type: item.type,
          date,
          payment_mode: dto.paymentMode || 'UPI',
          status: 'PAID',
          person_name: item.personName,
          parent_id: id,
          notes: dto.notes || (isFullyPaid ? 'Full Settlement' : 'Partial Payment'),
          split_group_id: item.splitGroupId || null,
          idempotency_key: randomUUID(),
        },
      ])
      .select()
      .single();

    if (childError || !child) {
      this.logger.error(`Failed to insert settlement child: ${childError?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: childError?.message || 'Failed to record settlement payment',
      });
    }

    await client
      .from('pending_transactions')
      .update({
        status: newStatus,
        amount: isFullyPaid ? Number(item.amount) : remaining,
      })
      .eq('id', id);

    // Income (they owe you): cash in. Expense (you owe): cash out.
    const amountChange = item.type === 'income' ? payAmount.toNumber() : -payAmount.toNumber();
    await this.balanceService.updateBalance(userId, amountChange, date, token);

    return {
      settlement: this.mapPending(child),
      parentStatus: newStatus,
      remainingAmount: isFullyPaid ? 0 : remaining,
    };
  }

  private mapPending(raw: any) {
    return {
      id: raw.id,
      userId: raw.user_id,
      amount: Number(raw.amount),
      type: raw.type,
      date: raw.date,
      notes: raw.notes || null,
      paymentMode: raw.payment_mode,
      status: raw.status,
      personName: raw.person_name,
      parentId: raw.parent_id || null,
      recipientUserId: raw.recipient_user_id || null,
      splitGroupId: raw.split_group_id || null,
      createdAt: raw.created_at,
    };
  }
}
