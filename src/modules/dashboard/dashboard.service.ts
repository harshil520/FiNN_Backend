import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { startOfMonth, endOfMonth } from 'date-fns';
import { resolveMonthDateOnlyRange } from '../../common/utils/month-range';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  async getMonthlyCashflow(userId: string, query: DashboardQueryDto, token?: string) {
    const { monthStart, monthEnd } = this.resolveDateRange(query.month);
    const client = this.supabaseService.getClient(token);

    // Call Supabase RPC get_monthly_cashflow or fallback to SQL query
    let totalIncome = 0;
    let totalExpense = 0;

    const { data: rpcData, error: rpcError } = await client
      .rpc('get_monthly_cashflow', {
        p_user_id: userId,
        p_month_start: monthStart,
        p_month_end: monthEnd,
      });

    if (!rpcError && rpcData && rpcData.length > 0) {
      totalIncome = Number(rpcData[0].total_income || 0);
      totalExpense = Number(rpcData[0].total_expense || 0);
    } else {
      // Fallback calculation directly from transactions_raw
      const { data: txs } = await client
        .from('transactions_raw')
        .select('amount, type')
        .eq('user_id', userId)
        .eq('status', 'PAID')
        .gte('date', monthStart)
        .lte('date', monthEnd);

      (txs || []).forEach((t) => {
        if (t.type === 'income') totalIncome += Number(t.amount || 0);
        else if (t.type === 'expense') totalExpense += Number(t.amount || 0);
      });
    }

    const recurringExpense = await this.sumSubscriptionPayments(userId, query.month, token);
    totalExpense += recurringExpense;

    return {
      monthStart,
      monthEnd,
      totalIncome: Number(totalIncome.toFixed(2)),
      totalExpense: Number(totalExpense.toFixed(2)),
      netBalance: Number((totalIncome - totalExpense).toFixed(2)),
    };
  }

  async getCategorySpending(userId: string, query: DashboardQueryDto, token?: string) {
    const { monthStart, monthEnd } = this.resolveDateRange(query.month);
    const client = this.supabaseService.getClient(token);

    const { data: rpcData, error: rpcError } = await client
      .rpc('get_monthly_category_spending', {
        p_user_id: userId,
        p_month_start: monthStart,
        p_month_end: monthEnd,
      });

    if (!rpcError && rpcData) {
      const mapped: Record<string, { name: string; color: string; icon: string; value: number; count: number }> = {};
      for (const c of rpcData) {
        mapped[c.category_name] = {
          name: c.category_name,
          color: c.category_color,
          icon: c.category_icon,
          value: Number(c.total_amount || 0),
          count: Number(c.transaction_count || 0),
        };
      }
      await this.mergeSubscriptionCategorySpend(userId, query.month, mapped, token);
      return Object.values(mapped).sort((a, b) => b.value - a.value);
    }

    // Direct fallback calculation
    const { data: txs } = await client
      .from('transactions_raw')
      .select('amount, category:categories(name, color, icon)')
      .eq('user_id', userId)
      .eq('type', 'expense')
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    const categoryMap: Record<string, { name: string; color: string; icon: string; value: number; count: number }> = {};

    (txs || []).forEach((t: any) => {
      const name = t.category?.name || 'Uncategorized';
      const color = t.category?.color || 'gray';
      const icon = t.category?.icon || 'HelpCircle';
      const amount = Number(t.amount || 0);

      if (!categoryMap[name]) {
        categoryMap[name] = { name, color, icon, value: 0, count: 0 };
      }
      categoryMap[name].value += amount;
      categoryMap[name].count += 1;
    });

    await this.mergeSubscriptionCategorySpend(userId, query.month, categoryMap, token);
    return Object.values(categoryMap).sort((a, b) => b.value - a.value);
  }

  async getSummary(userId: string, token?: string) {
    await this.subscriptionsService.processDueSubscriptions(userId, token);
    const client = this.supabaseService.getClient(token);
    const balance = await this.balanceService.getBalance(userId, token);
    const cashflow = await this.getMonthlyCashflow(userId, {}, token);
    const categorySpending = await this.getCategorySpending(userId, {}, token);

    // Latest 5 transactions
    const { data: recentTransactions } = await client
      .from('transactions_raw')
      .select('*, category:categories(*)')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(5);

    // Active pending items count & total
    const { data: pendingItems } = await client
      .from('pending_transactions')
      .select('amount, type')
      .eq('user_id', userId)
      .eq('status', 'PENDING');

    let totalPendingReceivable = 0;
    let totalPendingPayable = 0;
    (pendingItems || []).forEach((p) => {
      if (p.type === 'income') totalPendingReceivable += Number(p.amount || 0);
      else totalPendingPayable += Number(p.amount || 0);
    });

    return {
      balance,
      cashflow,
      categorySpending,
      recentTransactions: (recentTransactions || []).map((t) => ({
        id: t.id,
        amount: Number(t.amount),
        type: t.type,
        date: t.date,
        notes: t.notes,
        paymentMode: t.payment_mode,
        category: t.category
          ? {
              id: t.category.id,
              name: t.category.name,
              icon: t.category.icon,
              color: t.category.color,
            }
          : null,
      })),
      pendingSummary: {
        activeCount: (pendingItems || []).length,
        totalReceivable: Number(totalPendingReceivable.toFixed(2)),
        totalPayable: Number(totalPendingPayable.toFixed(2)),
      },
    };
  }

  private resolveDateRange(monthKey?: string) {
    const now = monthKey
      ? (() => {
          const [y, m] = monthKey.split('-').map(Number);
          return new Date(y, m - 1, 1);
        })()
      : new Date();

    return {
      monthStart: startOfMonth(now).toISOString(),
      monthEnd: endOfMonth(now).toISOString(),
    };
  }

  private async sumSubscriptionPayments(userId: string, monthKey?: string, token?: string) {
    const { monthStart, monthEnd } = resolveMonthDateOnlyRange(monthKey);
    const client = this.supabaseService.getClient(token);
    const { data } = await client
      .from('subscription_payments_raw')
      .select('amount')
      .eq('user_id', userId)
      .gte('payment_date', monthStart)
      .lte('payment_date', monthEnd);
    return (data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  }

  private async mergeSubscriptionCategorySpend(
    userId: string,
    monthKey: string | undefined,
    categoryMap: Record<string, { name: string; color: string; icon: string; value: number; count: number }>,
    token?: string,
  ) {
    const { monthStart, monthEnd } = resolveMonthDateOnlyRange(monthKey);
    const client = this.supabaseService.getClient(token);
    const { data } = await client
      .from('subscription_payments_raw')
      .select('amount, subscription:subscriptions(name, category:categories(name, color, icon))')
      .eq('user_id', userId)
      .gte('payment_date', monthStart)
      .lte('payment_date', monthEnd);

    for (const row of data || []) {
      const cat = (row as any).subscription?.category;
      const name = cat?.name || (row as any).subscription?.name || 'Recurring';
      const color = cat?.color || 'purple';
      const icon = cat?.icon || 'zap';
      const amount = Number(row.amount || 0);
      if (!categoryMap[name]) {
        categoryMap[name] = { name, color, icon, value: 0, count: 0 };
      }
      categoryMap[name].value += amount;
      categoryMap[name].count += 1;
    }
  }
}
