import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { startOfMonth, endOfMonth, subMonths, parseISO } from 'date-fns';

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

  async getSavingsRate(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const now = new Date();
    const monthStart = startOfMonth(now).toISOString();
    const monthEnd = endOfMonth(now).toISOString();

    // 1. Total income for current month
    const { data: incomeTx } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('type', 'income')
      .eq('status', 'PAID')
      .gte('date', monthStart)
      .lte('date', monthEnd);

    const totalIncome = (incomeTx || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);

    // 2. Net savings from ledger (contributions - withdrawals)
    const { data: ledgerEntries } = await client
      .from('savings_ledger_raw')
      .select('amount, type')
      .eq('user_id', userId)
      .gte('date', monthStart)
      .lte('date', monthEnd);

    let netSavings = 0;
    (ledgerEntries || []).forEach((e) => {
      const type = (e.type || '').toUpperCase();
      const amount = Number(e.amount || 0);
      if (type === 'CONTRIBUTION') netSavings += amount;
      else if (type === 'WITHDRAWAL') netSavings -= amount;
    });

    const rate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

    return {
      rate: Number(Math.max(0, Math.min(100, rate)).toFixed(1)),
      totalIncome: Number(totalIncome.toFixed(2)),
      totalSaved: Number(netSavings.toFixed(2)),
    };
  }

  async getInsights(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const now = new Date();
    const currentStart = startOfMonth(now).toISOString();
    const currentEnd = endOfMonth(now).toISOString();
    const prevStart = startOfMonth(subMonths(now, 1)).toISOString();
    const prevEnd = endOfMonth(subMonths(now, 1)).toISOString();

    // 1. Current Month Transactions
    const { data: currentTxs } = await client
      .from('transactions_raw')
      .select('*, category:categories(name, color)')
      .eq('user_id', userId)
      .eq('status', 'PAID')
      .gte('date', currentStart)
      .lte('date', currentEnd);

    // 2. Previous Month Expenses
    const { data: prevTxs } = await client
      .from('transactions_raw')
      .select('amount')
      .eq('user_id', userId)
      .eq('type', 'expense')
      .eq('status', 'PAID')
      .gte('date', prevStart)
      .lte('date', prevEnd);

    const prevExpenseTotal = (prevTxs || []).reduce((sum, t) => sum + Number(t.amount || 0), 0);

    let currentIncome = 0;
    let currentExpense = 0;
    let discretionaryTotal = 0;
    const paymentModeMap: Record<string, number> = {};

    (currentTxs || []).forEach((t: any) => {
      const amount = Number(t.amount || 0);
      const mode = t.payment_mode || 'Unknown';

      if (t.type === 'income') {
        currentIncome += amount;
      } else if (t.type === 'expense') {
        currentExpense += amount;
        paymentModeMap[mode] = (paymentModeMap[mode] || 0) + amount;

        const catName = (t.category?.name || t.notes || '').toLowerCase();
        if (DISCRETIONARY_KEYWORDS.some((k) => catName.includes(k))) {
          discretionaryTotal += amount;
        }
      }
    });

    const savingsRate = await this.getSavingsRate(userId, token);

    // MoM change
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

    return {
      savingsRate,
      discretionarySpending: {
        amount: Number(discretionaryTotal.toFixed(2)),
        percentage: currentExpense > 0 ? Number(((discretionaryTotal / currentExpense) * 100).toFixed(1)) : 0,
      },
      momComparison: {
        currentExpense: Number(currentExpense.toFixed(2)),
        previousExpense: Number(prevExpenseTotal.toFixed(2)),
        changePercentage: Number(momExpenseChangePct.toFixed(1)),
        isIncreased: currentExpense > prevExpenseTotal,
      },
      paymentModeDistribution: paymentModes,
    };
  }
}
