import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { CreateSubscriptionDto, SubscriptionFrequency } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { RecordSubscriptionPaymentDto } from './dto/record-subscription-payment.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { addMonths, addYears, parseISO } from 'date-fns';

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

    return (data || []).map((s) => this.mapSubscription(s));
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

    return this.mapSubscription(data);
  }

  async createSubscription(userId: string, dto: CreateSubscriptionDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('subscriptions')
      .insert([
        {
          user_id: userId,
          name: dto.name,
          amount: dto.amount,
          frequency: dto.frequency,
          next_due_date: dto.nextDueDate,
          start_date: dto.startDate || dto.nextDueDate,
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

    return this.mapSubscription(data);
  }

  async updateSubscription(userId: string, id: string, dto: UpdateSubscriptionDto, token?: string) {
    await this.getSubscription(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.amount !== undefined) updates.amount = dto.amount;
    if (dto.frequency !== undefined) updates.frequency = dto.frequency;
    if (dto.nextDueDate !== undefined) updates.next_due_date = dto.nextDueDate;
    if (dto.startDate !== undefined) updates.start_date = dto.startDate;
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

    return (data || []).map((p) => ({
      id: p.id,
      subscriptionId: p.subscription_id,
      subscriptionName: p.subscription?.name || p.name,
      amount: Number(p.amount),
      paymentDate: p.payment_date,
      transactionId: p.transaction_id || null,
      createdAt: p.created_at,
    }));
  }

  async recordPayment(userId: string, subscriptionId: string, dto: RecordSubscriptionPaymentDto, token?: string) {
    const sub = await this.getSubscription(userId, subscriptionId, token);
    const client = this.supabaseService.getClient(token);
    const amount = dto.amount || sub.amount;
    const paymentDate = dto.paymentDate || new Date().toISOString();

    // 1. Insert payment record
    const { data: payment, error: payError } = await client
      .from('subscription_payments_raw')
      .insert([
        {
          user_id: userId,
          subscription_id: subscriptionId,
          name: sub.name,
          amount,
          payment_date: paymentDate,
          skip_balance_update: false,
        },
      ])
      .select()
      .single();

    if (payError || !payment) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to record subscription payment',
      });
    }

    // 2. Deduct from available balance
    await this.balanceService.updateBalance(userId, -amount, paymentDate, token);

    // 3. Advance next due date
    const currentDue = parseISO(sub.nextDueDate);
    const advancedDue = sub.frequency === SubscriptionFrequency.YEARLY
      ? addYears(currentDue, 1)
      : addMonths(currentDue, 1);

    await client
      .from('subscriptions')
      .update({ next_due_date: advancedDue.toISOString() })
      .eq('id', subscriptionId);

    return {
      payment: {
        id: payment.id,
        subscriptionId: payment.subscription_id,
        name: sub.name,
        amount: Number(payment.amount),
        paymentDate: payment.payment_date,
      },
      nextDueDate: advancedDue.toISOString(),
    };
  }

  private mapSubscription(raw: any) {
    return {
      id: raw.id,
      userId: raw.user_id,
      name: raw.name,
      amount: Number(raw.amount),
      frequency: raw.frequency,
      nextDueDate: raw.next_due_date,
      startDate: raw.start_date || null,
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
