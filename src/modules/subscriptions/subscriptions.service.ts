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
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { RecordSubscriptionPaymentDto } from './dto/record-subscription-payment.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { advanceDueDate, computePendingDueDate, isOnOrBeforeToday, shouldAutoChargeOnCreate, toDateOnly } from './subscription-due.util';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async listSubscriptions(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('subscriptions')
      .select('*, category:categories(*)')
      .eq('user_id', userId)
      .order('next_due_date', { ascending: true });

    if (error) {
      this.logger.error(`Error listing subscriptions for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch subscriptions',
      });
    }

    const { data: payments } = await client
      .from('subscription_payments_raw')
      .select('subscription_id, payment_date')
      .eq('user_id', userId)
      .order('payment_date', { ascending: false });

    const lastPayBySub = new Map<string, string>();
    for (const p of payments || []) {
      if (!lastPayBySub.has(p.subscription_id)) {
        lastPayBySub.set(p.subscription_id, p.payment_date);
      }
    }

    return (data || []).map((s) => this.mapSubscription(s, lastPayBySub.get(s.id)));
  }

  async getSubscription(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('subscriptions')
      .select('*, category:categories(*)')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Subscription not found',
      });
    }

    if (data.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this subscription',
      });
    }

    const { data: lastPayRows } = await client
      .from('subscription_payments_raw')
      .select('payment_date')
      .eq('subscription_id', id)
      .order('payment_date', { ascending: false })
      .limit(1);

    return this.mapSubscription(data, lastPayRows?.[0]?.payment_date);
  }

  async createSubscription(userId: string, dto: CreateSubscriptionDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const dbName = dto.paymentMode ? `${dto.name} [${dto.paymentMode}]` : dto.name;
    const { data, error } = await client
      .from('subscriptions')
      .insert([
        {
          user_id: userId,
          name: dbName,
          amount: dto.amount,
          frequency: dto.frequency,
          next_due_date: toDateOnly(dto.nextDueDate),
          start_date: toDateOnly(dto.startDate || dto.nextDueDate),
          category_id: dto.categoryId || null,
        },
      ])
      .select('*, category:categories(*)')
      .single();

    if (error || !data) {
      this.logger.error(`Error creating subscription: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create subscription',
      });
    }

    const mapped = this.mapSubscription(data);
    if (shouldAutoChargeOnCreate(dto.nextDueDate)) {
      const charged = await this.tryChargeDue(
        userId,
        mapped.id,
        toDateOnly(dto.nextDueDate),
        token,
      );
      if (charged === 'paid') {
        return this.getSubscription(userId, mapped.id, token);
      }
    }
    return mapped;
  }

  async processDueSubscriptions(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: subs } = await client
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId);

    const { data: payments } = await client
      .from('subscription_payments_raw')
      .select('subscription_id, payment_date')
      .eq('user_id', userId)
      .order('payment_date', { ascending: false });

    const lastPayBySub = new Map<string, string>();
    for (const pay of payments || []) {
      if (!lastPayBySub.has(pay.subscription_id)) {
        lastPayBySub.set(pay.subscription_id, pay.payment_date);
      }
    }

    const now = new Date();
    const results: { id: string; status: 'paid' | 'insufficient' | 'skipped' }[] = [];
    for (const raw of subs || []) {
      const pendingDue = computePendingDueDate({
        startDate: raw.start_date,
        nextDueDate: raw.next_due_date,
        frequency: raw.frequency,
        lastPaymentDate: lastPayBySub.get(raw.id),
        now,
      });
      if (!isOnOrBeforeToday(pendingDue, now)) {
        results.push({ id: raw.id, status: 'skipped' });
        continue;
      }
      const status = await this.tryChargeDue(userId, raw.id, toDateOnly(pendingDue), token);
      results.push({ id: raw.id, status });
    }
    return results;
  }

  private async tryChargeDue(
    userId: string,
    subscriptionId: string,
    paymentDate: string,
    token?: string,
  ): Promise<'paid' | 'insufficient'> {
    try {
      await this.recordPayment(userId, subscriptionId, { paymentDate }, token);
      return 'paid';
    } catch (err) {
      if (err instanceof BadRequestException) {
        return 'insufficient';
      }
      throw err;
    }
  }

  async updateSubscription(userId: string, id: string, dto: UpdateSubscriptionDto, token?: string) {
    const sub = await this.getSubscription(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {};
    if (dto.name !== undefined || dto.paymentMode !== undefined) {
      const name = dto.name !== undefined ? dto.name : sub.name;
      const paymentMode = dto.paymentMode !== undefined ? dto.paymentMode : sub.paymentMode;
      updates.name = paymentMode ? `${name} [${paymentMode}]` : name;
    }
    if (dto.amount !== undefined) updates.amount = dto.amount;
    if (dto.frequency !== undefined) updates.frequency = dto.frequency;
    if (dto.nextDueDate !== undefined) updates.next_due_date = toDateOnly(dto.nextDueDate);
    if (dto.startDate !== undefined) updates.start_date = toDateOnly(dto.startDate);
    if (dto.categoryId !== undefined) updates.category_id = dto.categoryId;

    const { data: updated, error } = await client
      .from('subscriptions')
      .update(updates)
      .eq('id', id)
      .select('*, category:categories(*)')
      .single();

    if (error || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update subscription',
      });
    }

    return this.mapSubscription(updated);
  }

  async deleteSubscription(userId: string, id: string, token?: string) {
    await this.getSubscription(userId, id, token);
    const client = this.supabaseService.getClient(token);

    // Delete associated payments first to prevent foreign key errors
    await client
      .from('subscription_payments_raw')
      .delete()
      .eq('subscription_id', id);

    const { error } = await client
      .from('subscriptions')
      .delete()
      .eq('id', id);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete subscription',
      });
    }

    return { message: 'Subscription deleted successfully' };
  }

  async listPayments(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('subscription_payments_raw')
      .select('*, subscription:subscriptions(name)')
      .eq('user_id', userId)
      .order('payment_date', { ascending: false });

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch subscription payments',
      });
    }

    return (data || []).map((p) => {
      let subName = p.subscription?.name || p.name || 'Recurring';
      let paymentMode: string | null = null;
      const modeMatch = subName.match(/^(.*)\s+\[(UPI|Card|Cash|Bank Transfer)\]$/i);
      if (modeMatch) {
        subName = modeMatch[1];
        paymentMode = modeMatch[2];
      }
      return {
        id: p.id,
        subscriptionId: p.subscription_id,
        subscriptionName: subName,
        paymentMode,
        amount: Number(p.amount),
        paymentDate: p.payment_date,
        transactionId: p.transaction_id || null,
        createdAt: p.created_at,
      };
    });
  }

  async recordPayment(userId: string, subscriptionId: string, dto: RecordSubscriptionPaymentDto, token?: string) {
    const sub = await this.getSubscription(userId, subscriptionId, token);
    const client = this.supabaseService.getClient(token);
    const amount = Number(dto.amount ?? sub.amount);
    const paymentDate = dto.paymentDate || new Date().toISOString();
    const paymentDateKey = toDateOnly(paymentDate);

    if (!amount || amount <= 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Payment amount must be greater than zero',
      });
    }

    // Block pay when liquid cash is insufficient — do not deduct or advance due.
    const balance = await this.balanceService.getBalance(userId, token);
    if (balance.availableBalance + 0.009 < amount) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: `Not enough liquid cash to pay this subscription. Available: ₹${Number(balance.availableBalance).toLocaleString('en-IN')}. Pay manually when cash is available.`,
      });
    }

    const { data: lastPayRows } = await client
      .from('subscription_payments_raw')
      .select('payment_date')
      .eq('subscription_id', subscriptionId)
      .order('payment_date', { ascending: false })
      .limit(1);

    const pendingDue = computePendingDueDate({
      startDate: sub.startDate,
      nextDueDate: sub.nextDueDate,
      frequency: sub.frequency,
      lastPaymentDate: lastPayRows?.[0]?.payment_date,
    });

    // Match FiNN columns: no `name` on subscription_payments_raw
    const { data: payment, error: payError } = await client
      .from('subscription_payments_raw')
      .insert([
        {
          user_id: userId,
          subscription_id: subscriptionId,
          amount,
          payment_date: paymentDateKey,
        },
      ])
      .select()
      .single();

    if (payError || !payment) {
      this.logger.error(
        `Failed to record subscription payment for ${subscriptionId}: ${payError?.message || 'unknown'}`,
      );
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: payError?.message || 'Failed to record subscription payment',
      });
    }

    // Deduct from liquid cash
    await this.balanceService.updateBalance(userId, -amount, paymentDate, token);

    // Advance due date to next cycle (handles due today / overdue / early pay)
    const advancedDue = advanceDueDate(pendingDue, sub.frequency);

    const { error: dueError } = await client
      .from('subscriptions')
      .update({ next_due_date: toDateOnly(advancedDue) })
      .eq('id', subscriptionId);

    if (dueError) {
      this.logger.error(`Payment saved but failed to advance due date: ${dueError.message}`);
    }

    return {
      payment: {
        id: payment.id,
        subscriptionId: payment.subscription_id,
        name: sub.name,
        amount: Number(payment.amount),
        paymentDate: payment.payment_date,
      },
      nextDueDate: toDateOnly(advancedDue),
      availableBalance: balance.availableBalance - amount,
    };
  }

  private mapSubscription(raw: any, lastPaymentDate?: string) {
    const nextDueDate = toDateOnly(
      computePendingDueDate({
        startDate: raw.start_date,
        nextDueDate: raw.next_due_date,
        frequency: raw.frequency,
        lastPaymentDate,
      }),
    );

    let name = raw.name || '';
    let paymentMode: string | null = null;
    const modeMatch = name.match(/^(.*)\s+\[(UPI|Card|Cash|Bank Transfer)\]$/i);
    if (modeMatch) {
      name = modeMatch[1];
      paymentMode = modeMatch[2];
    }

    return {
      id: raw.id,
      userId: raw.user_id,
      name,
      paymentMode,
      amount: Number(raw.amount),
      frequency: raw.frequency,
      nextDueDate,
      startDate: raw.start_date ? toDateOnly(raw.start_date) : null,
      categoryId: raw.category_id || null,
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
