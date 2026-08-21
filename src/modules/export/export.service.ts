import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { format } from 'date-fns';

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async exportTransactionsCsv(userId: string, token?: string): Promise<string> {
    const client = this.supabaseService.getClient(token);
    const { data: txs, error } = await client
      .from('transactions_raw')
      .select('*, category:categories(name)')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (error) {
      throw new InternalServerErrorException('Failed to fetch transactions for export');
    }

    const headers = ['Date', 'Type', 'Category', 'Amount', 'PaymentMode', 'Status', 'Notes'];
    const rows = (txs || []).map((t: any) => [
      t.date ? format(new Date(t.date), 'yyyy-MM-dd') : '',
      t.type,
      t.category?.name || 'Uncategorized',
      t.amount,
      t.payment_mode || '',
      t.status || '',
      t.notes || '',
    ]);

    return this.convertToCsv(headers, rows);
  }

  async exportLoansCsv(userId: string, token?: string): Promise<string> {
    const client = this.supabaseService.getClient(token);
    const { data: loans, error } = await client
      .from('loans')
      .select('*')
      .eq('user_id', userId)
      .order('start_date', { ascending: false });

    if (error) {
      throw new InternalServerErrorException('Failed to fetch loans for export');
    }

    const headers = [
      'StartDate',
      'Person',
      'Direction',
      'Principal',
      'Status',
      'LoanMode',
      'InterestRate',
      'Notes',
    ];
    const rows = (loans || []).map((l: any) => [
      l.start_date ? format(new Date(l.start_date), 'yyyy-MM-dd') : '',
      l.person_name,
      l.direction,
      l.principal_amount,
      l.status,
      l.loan_mode,
      l.interest_rate,
      l.notes || '',
    ]);

    return this.convertToCsv(headers, rows);
  }

  async exportFullBackup(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);

    const [
      { data: profile },
      { data: categories },
      { data: transactions },
      { data: loans },
      { data: goals },
      { data: assets },
      { data: subscriptions },
      { data: pending },
      { data: budgets },
      { data: emergencyFund },
      { data: savingsLedger },
    ] = await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      client.from('categories').select('*').or(`user_id.is.null,user_id.eq.${userId}`),
      client.from('transactions_raw').select('*, category:categories(*)').eq('user_id', userId),
      client.from('loans').select('*, payments:loan_payments_raw(*)').eq('user_id', userId),
      client.from('financial_goals').select('*').eq('user_id', userId),
      client.from('assets_raw').select('*').eq('user_id', userId),
      client.from('subscriptions').select('*, category:categories(*)').eq('user_id', userId),
      client.from('pending_transactions').select('*').eq('user_id', userId),
      client.from('budgets').select('*, category:categories(*)').eq('user_id', userId),
      client.from('emergency_fund').select('*').eq('user_id', userId).maybeSingle(),
      client.from('savings_ledger_raw').select('*').eq('user_id', userId),
    ]);

    return {
      metadata: {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        app: 'FiNN',
        recordCounts: {
          transactions: (transactions || []).length,
          loans: (loans || []).length,
          goals: (goals || []).length,
          assets: (assets || []).length,
          subscriptions: (subscriptions || []).length,
          pending: (pending || []).length,
          budgets: (budgets || []).length,
          categories: (categories || []).length,
        },
      },
      payload: {
        profile: profile || null,
        categories: categories || [],
        transactions: transactions || [],
        loans: loans || [],
        goals: goals || [],
        assets: assets || [],
        subscriptions: subscriptions || [],
        pendingTransactions: pending || [],
        budgets: budgets || [],
        emergencyFund: emergencyFund || null,
        savingsLedger: savingsLedger || [],
      },
    };
  }

  private convertToCsv(headers: string[], rows: (string | number)[][]): string {
    const headerLine = headers.join(',');
    const bodyLines = rows.map((row) =>
      row
        .map((val) => {
          const str = String(val ?? '');
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(','),
    );
    return [headerLine, ...bodyLines].join('\n');
  }
}
