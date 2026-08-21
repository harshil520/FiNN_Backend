import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { ErrorCode } from '../../common/constants/error-codes';

@Injectable()
export class SavingsLedgerService {
  private readonly logger = new Logger(SavingsLedgerService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async listEntries(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('savings_ledger_raw')
      .select('*, goal:financial_goals(name)')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (error) {
      this.logger.error(`Error listing savings ledger for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch savings ledger entries',
      });
    }

    return (data || []).map((e) => ({
      id: e.id,
      userId: e.user_id,
      goalId: e.goal_id || null,
      goalName: e.goal?.name || (e.is_emergency_fund ? 'Emergency Fund' : null),
      isEmergencyFund: e.is_emergency_fund || false,
      amount: Number(e.amount),
      type: (e.type || 'CONTRIBUTION').toUpperCase(),
      date: e.date,
      notes: e.notes || null,
      createdAt: e.created_at,
    }));
  }
}
