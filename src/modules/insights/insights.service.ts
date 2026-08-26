import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { resolveMonthDateOnlyRange } from '../../common/utils/month-range';

const DISCRETIONARY_KEYWORDS = [
  'dining',
  'restaurant',
  'coffee',
  'shopping',
  'entertainment',
  'travel',
  'games',
  'movies',
  'subscription',
  'fun',
  'luxury',
];

@Injectable()
export class InsightsService {
  private readonly logger = new Logger(InsightsService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async getSavingsRate(userId: string, token?: string, month?: string) {
    const { monthStart, monthEnd } = resolveMonthDateOnlyRange(month);
    const client = this.supabaseService.getClient(token);

    const { data: incomeTx } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('type', 'income')
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    const { data: expenseTx } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('type', 'expense')
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    const { data: subPays } = await client
      .from('subscription_payments_raw')
      .select('amount')
      .eq('user_id', userId)
      .gte('payment_date', monthStart)
      .lte('payment_date', monthEnd);

    const totalIncome = (incomeTx || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const txExpense = (expenseTx || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const recurringExpense = (subPays || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalExpense = txExpense + recurringExpense;
    const totalSaved = totalIncome - totalExpense;
    const rate = totalIncome > 0 ? (totalSaved / totalIncome) * 100 : 0;

    return {
      rate: Number(rate.toFixed(1)),
      totalIncome: Number(totalIncome.toFixed(2)),
      totalSaved: Number(totalSaved.toFixed(2)),
      totalExpense: Number(totalExpense.toFixed(2)),
      monthStart,
      monthEnd,
    };
  }

  async getInsights(userId: string, token?: string, month?: string) {
    const client = this.supabaseService.getClient(token);
    const range = resolveMonthDateOnlyRange(month);
    const { monthStart, monthEnd, prevStart, prevEnd } = range;

    const { data: currentTxs } = await client
      .from('transactions_raw')
      .select('*, category:categories(name, color, icon)')
      .eq('user_id', userId)
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    const { data: prevTxs } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('type', 'expense')
      .eq('status', 'PAID')
      .gte('date', prevStart)
      .lte('date', prevEnd);

    const { data: subPays } = await client
      .from('subscription_payments_raw')
      .select(
        'amount, payment_date, subscription:subscriptions(name, category:categories(name, color, icon))',
      )
      .eq('user_id', userId)
      .gte('payment_date', monthStart)
      .lte('payment_date', monthEnd);

    const { data: prevSubPays } = await client
      .from('subscription_payments_raw')
      .select('amount')
      .eq('user_id', userId)
      .gte('payment_date', prevStart)
      .lte('payment_date', prevEnd);

    const { data: pendingItems } = await client
      .from('pending_transactions')
      .select('amount, type, date, status, person_name')
      .eq('user_id', userId)
      .neq('status', 'PAID')
      .eq('type', 'expense')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    let currentIncome = 0;
    let currentExpense = 0;
    let discretionaryTotal = 0;
    const paymentModeMap: Record<string, number> = {};
    const categoryMap: Record<
      string,
      { name: string; color: string; icon: string; value: number; count: number }
    > = {};

    const addCategory = (
      name: string,
      amount: number,
      color = 'gray',
      icon = 'tag',
    ) => {
      if (!categoryMap[name]) {
        categoryMap[name] = { name, color, icon, value: 0, count: 0 };
      }
      categoryMap[name].value += amount;
      categoryMap[name].count += 1;
    };

    (currentTxs || []).forEach((t: any) => {
      const amount = Number(t.amount || 0);
      const mode = t.payment_mode || 'Unknown';

      if (t.type === 'income') {
        currentIncome += amount;
      } else if (t.type === 'expense') {
        currentExpense += amount;
        paymentModeMap[mode] = (paymentModeMap[mode] || 0) + amount;
        const catName = t.category?.name || 'Uncategorized';
        addCategory(catName, amount, t.category?.color || 'gray', t.category?.icon || 'tag');
        const hay = (catName + ' ' + (t.notes || '')).toLowerCase();
        if (DISCRETIONARY_KEYWORDS.some((k) => hay.includes(k))) {
          discretionaryTotal += amount;
        }
      }
    });

    let recurringExpense = 0;
    (subPays || []).forEach((row: any) => {
      const amount = Number(row.amount || 0);
      recurringExpense += amount;
      currentExpense += amount;
      const cat = row.subscription?.category;
      const name = cat?.name || row.subscription?.name || 'Recurring';
      addCategory(name, amount, cat?.color || 'purple', cat?.icon || 'zap');
      const hay = (name + ' ' + (row.subscription?.name || '')).toLowerCase();
      if (DISCRETIONARY_KEYWORDS.some((k) => hay.includes(k))) {
        discretionaryTotal += amount;
      }
    });

    const unsettledAmount = (pendingItems || []).reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0,
    );
    const behavioralExpense = currentExpense + unsettledAmount;

    const prevExpenseTotal =
      (prevTxs || []).reduce((sum, t) => sum + Number(t.amount || 0), 0) +
      (prevSubPays || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const savingsRate = await this.getSavingsRate(userId, token, month);

    let momExpenseChangePct = 0;
    if (prevExpenseTotal > 0) {
      momExpenseChangePct = ((currentExpense - prevExpenseTotal) / prevExpenseTotal) * 100;
    }

    const paymentModes = Object.entries(paymentModeMap)
      .map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
        percentage: currentExpense > 0 ? Number(((value / currentExpense) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const categorySpending = Object.values(categoryMap)
      .map((c) => ({
        ...c,
        value: Number(c.value.toFixed(2)),
        percentage:
          currentExpense > 0 ? Number(((c.value / currentExpense) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.value - a.value);

    return {
      savingsRate,
      cashflow: {
        totalIncome: Number(currentIncome.toFixed(2)),
        totalExpense: Number(currentExpense.toFixed(2)),
        netBalance: Number((currentIncome - currentExpense).toFixed(2)),
        monthStart,
        monthEnd,
      },
      discretionarySpending: {
        amount: Number(discretionaryTotal.toFixed(2)),
        percentage:
          currentExpense > 0
            ? Number(((discretionaryTotal / currentExpense) * 100).toFixed(1))
            : 0,
      },
      momComparison: {
        currentExpense: Number(currentExpense.toFixed(2)),
        previousExpense: Number(prevExpenseTotal.toFixed(2)),
        changePercentage: Number(momExpenseChangePct.toFixed(1)),
        isIncreased: currentExpense > prevExpenseTotal,
      },
      paymentModeDistribution: paymentModes,
      categorySpending,
      recurringExpense: {
        amount: Number(recurringExpense.toFixed(2)),
        percentage:
          currentExpense > 0
            ? Number(((recurringExpense / currentExpense) * 100).toFixed(1))
            : 0,
      },
      unsettledPayables: {
        amount: Number(unsettledAmount.toFixed(2)),
        count: (pendingItems || []).length,
        percentage:
          behavioralExpense > 0
            ? Number(((unsettledAmount / behavioralExpense) * 100).toFixed(1))
            : 0,
      },
    };
  }
}
