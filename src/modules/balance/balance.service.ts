import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { ErrorCode } from '../../common/constants/error-codes';

export interface UserBalance {
  availableBalance: number;
  totalSavingAmount: number;
  lastUpdated?: string;
}

@Injectable()
export class BalanceService {
  private readonly logger = new Logger(BalanceService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async getBalance(userId: string, token?: string): Promise<UserBalance> {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('balance')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      this.logger.error(`Error fetching balance for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not retrieve user balance',
      });
    }

    if (!data) {
      return {
        availableBalance: 0,
        totalSavingAmount: 0,
      };
    }

    return {
      availableBalance: Number(data.available_balance || 0),
      totalSavingAmount: Number(data.total_saving_amount || 0),
      lastUpdated: data.last_updated || undefined,
    };
  }

  async updateBalance(
    userId: string,
    amountChange: number,
    date?: string | Date,
    token?: string,
  ): Promise<void> {
    const isoDate = date instanceof Date ? date.toISOString() : date || new Date().toISOString();
    const client = this.supabaseService.getClient(token);

    const { error } = await client.rpc('update_user_balance', {
      p_user_id: userId,
      p_amount_change: amountChange,
      p_date: isoDate,
    });

    if (error) {
      this.logger.error(`Error updating balance for ${userId} (${amountChange}): ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to update user balance: ' + error.message,
      });
    }
  }
}
