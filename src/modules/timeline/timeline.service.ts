import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { TimelineQueryDto } from './dto/timeline-query.dto';
import { parseISO } from 'date-fns';

export interface TimelineItem {
  id: string;
  date: string;
  amount: number;
  type: 'income' | 'expense';
  title: string;
  description: string;
  sourceType:
    | 'TRANSACTION'
    | 'LOAN_PAYMENT'
    | 'PENDING'
    | 'SPLIT_SETTLED'
    | 'ASSET_BUY'
    | 'ASSET_SELL'
    | 'SUBSCRIPTION'
    | 'GOAL_CONTRIBUTION'
    | 'GOAL_WITHDRAWAL'
    | 'EMERGENCY_FUND';
  status?: string;
  category?: any;
}

@Injectable()
export class TimelineService {
  private readonly logger = new Logger(TimelineService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async getTimeline(userId: string, query: TimelineQueryDto, token?: string) {
    const client = this.supabaseService.getClient(token);

    // 1. Standard Transactions
    const { data: txs } = await client
      .from('transactions_raw')
      .select('*, category:categories(*)')
      .eq('user_id', userId);

    // 2. Loans & Payments
    const { data: loans } = await client
      .from('loans')
      .select('*, payments:loan_payments_raw(*)')
      .eq('user_id', userId);

    // 3. Paid Pending Settlements
    const { data: pending } = await client
      .from('pending_transactions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'PAID');

    // 4. Assets
    const { data: assets } = await client
      .from('assets_raw')
      .select('*')
      .eq('user_id', userId);

    // 5. Subscription Payments
    const { data: subPayments } = await client
      .from('subscription_payments_raw')
      .select('*, subscription:subscriptions(name)')
      .eq('user_id', userId);

    // 6. Goal / emergency fund transfers
    const { data: ledger } = await client
      .from('savings_ledger_raw')
      .select('*, goal:financial_goals(name)')
      .eq('user_id', userId);

    const aggregated: TimelineItem[] = [];

    // Transactions
    (txs || []).forEach((t: any) => {
      aggregated.push({
        id: t.id,
        date: t.date,
        amount: Number(t.amount),
        type: t.type,
        title: t.notes || t.category?.name || 'Transaction',
        description: `Via ${t.payment_mode || 'Unknown'}`,
        sourceType: 'TRANSACTION',
        status: t.status,
        category: t.category
          ? {
              id: t.category.id,
              name: t.category.name,
              icon: t.category.icon,
              color: t.category.color,
            }
          : null,
      });
    });

    // Loan Payments
    (loans || []).forEach((loan: any) => {
      (loan.payments || []).forEach((p: any) => {
        aggregated.push({
          id: p.id,
          date: p.date,
          amount: Number(p.amount),
          type: loan.direction === 'Borrowed' ? 'expense' : 'income',
          title: `Loan: ${loan.person_name}`,
          description: `${p.type || 'Loan'} Payment`,
          sourceType: 'LOAN_PAYMENT',
          status: 'PAID',
        });
      });
    });

    // Pending Settlements
    (pending || []).forEach((p: any) => {
      const isSplit = !!p.split_group_id;
      aggregated.push({
        id: p.id,
        date: p.date,
        amount: Number(p.amount),
        type: p.type,
        title: isSplit ? `Split: ${p.person_name}` : `Settlement: ${p.person_name}`,
        description: p.notes || (isSplit ? 'Group Expense Share' : 'Pending Item Settled'),
        sourceType: isSplit ? 'SPLIT_SETTLED' : 'PENDING',
        status: 'PAID',
      });
    });

    // Assets Purchases / Sales
    (assets || []).forEach((a: any) => {
      if (a.created_at) {
        aggregated.push({
          id: `${a.id}-buy`,
          date: a.created_at,
          amount: Number(a.value),
          type: 'expense',
          title: `Asset Purchase: ${a.name}`,
          description: `Invested in ${a.type}`,
          sourceType: 'ASSET_BUY',
          status: 'PAID',
        });
      }
      if (a.sell_price && a.sold_date) {
        aggregated.push({
          id: `${a.id}-sell`,
          date: a.sold_date,
          amount: Number(a.sell_price),
          type: 'income',
          title: `Asset Sale: ${a.name}`,
          description: `Liquidated ${a.type}`,
          sourceType: 'ASSET_SELL',
          status: 'PAID',
        });
      }
    });

    // Subscription Payments
    (subPayments || []).forEach((sp: any) => {
      if (sp.skip_balance_update !== true) {
        let name = sp.subscription?.name || sp.name || 'Subscription';
        let paymentMode = 'Unknown';
        const modeMatch = name.match(/^(.*)\s+\[(UPI|Card|Cash|Bank Transfer)\]$/i);
        if (modeMatch) {
          name = modeMatch[1];
          paymentMode = modeMatch[2];
        }
        aggregated.push({
          id: sp.id,
          date: sp.payment_date,
          amount: Number(sp.amount),
          type: 'expense',
          title: name,
          description: `Via ${paymentMode} (Recurring)`,
          sourceType: 'SUBSCRIPTION',
          status: 'PAID',
        });
      }
    });

    // Goal contributions / withdrawals and emergency fund
    (ledger || []).forEach((e: any) => {
      const isWithdrawal = String(e.type || '').toUpperCase() === 'WITHDRAWAL';
      const isEmergency = !!e.is_emergency_fund;
      const goalName = e.goal?.name || 'goal';
      aggregated.push({
        id: e.id,
        date: e.date,
        amount: Number(e.amount),
        type: isWithdrawal ? 'income' : 'expense',
        title: isEmergency
          ? isWithdrawal
            ? 'Emergency fund withdrawal'
            : 'Emergency fund deposit'
          : isWithdrawal
            ? `Withdrew from ${goalName}`
            : `Added to ${goalName}`,
        description: e.notes || (isEmergency ? 'Emergency reserve' : 'Goal transfer'),
        sourceType: isEmergency
          ? 'EMERGENCY_FUND'
          : isWithdrawal
            ? 'GOAL_WITHDRAWAL'
            : 'GOAL_CONTRIBUTION',
        status: 'PAID',
      });
    });

    // Chronological Sort
    aggregated.sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime());

    // Pagination
    const page = query.page || 1;
    const limit = query.limit || 20;
    const offset = query.offset !== undefined ? query.offset : (page - 1) * limit;
    const paginated = aggregated.slice(offset, offset + limit);
    const total = aggregated.length;
    const totalPages = Math.ceil(total / limit);

    return {
      data: paginated,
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
}
