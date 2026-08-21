import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { UpsertEmergencyFundDto } from './dto/upsert-emergency-fund.dto';
import { EmergencyFundTransactionDto } from './dto/emergency-fund-transaction.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import Decimal from 'decimal.js';

@Injectable()
export class EmergencyFundService {
  private readonly logger = new Logger(EmergencyFundService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async getFund(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('emergency_fund')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      this.logger.error(`Error fetching emergency fund for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch emergency fund',
      });
    }

    if (!data) {
      return {
        currentAmount: 0,
        targetAmount: 0,
        percentage: 0,
        lastUpdated: null,
      };
    }

    return this.mapFund(data);
  }

  async upsertFund(userId: string, dto: UpsertEmergencyFundDto, token?: string) {
    const existing = await this.getFund(userId, token);
    const client = this.supabaseService.getClient(token);
    const currentAmount = dto.currentAmount !== undefined ? dto.currentAmount : existing.currentAmount;

    const { data, error } = await client
      .from('emergency_fund')
      .upsert({
        user_id: userId,
        target_amount: dto.targetAmount,
        current_amount: currentAmount,
        last_updated: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !data) {
      this.logger.error(`Error upserting emergency fund for ${userId}: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to update emergency fund',
      });
    }

    return this.mapFund(data);
  }

  async contribute(userId: string, dto: EmergencyFundTransactionDto, token?: string) {
    const existing = await this.getFund(userId, token);
    const client = this.supabaseService.getClient(token);
    const newCurrent = new Decimal(existing.currentAmount).plus(dto.amount).toNumber();
    const date = dto.date || new Date().toISOString();

    // 1. Upsert emergency fund
    const { data, error } = await client
      .from('emergency_fund')
      .upsert({
        user_id: userId,
        current_amount: newCurrent,
        target_amount: existing.targetAmount,
        last_updated: date,
      })
      .select()
      .single();

    if (error || !data) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to record emergency fund contribution',
      });
    }

    // 2. Insert into savings ledger
    await client.from('savings_ledger_raw').insert([
      {
        user_id: userId,
        is_emergency_fund: true,
        amount: dto.amount,
        type: 'CONTRIBUTION',
        date,
        notes: dto.notes || 'Emergency fund deposit',
      },
    ]);

    // 3. Deduct from available balance
    await this.balanceService.updateBalance(userId, -dto.amount, date, token);

    return this.mapFund(data);
  }

  async withdraw(userId: string, dto: EmergencyFundTransactionDto, token?: string) {
    const existing = await this.getFund(userId, token);
    const client = this.supabaseService.getClient(token);

    if (existing.currentAmount < dto.amount) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: `Insufficient emergency fund balance. Available: ${existing.currentAmount}`,
      });
    }

    const newCurrent = new Decimal(existing.currentAmount).minus(dto.amount).toNumber();
    const date = dto.date || new Date().toISOString();

    // 1. Upsert emergency fund
    const { data, error } = await client
      .from('emergency_fund')
      .upsert({
        user_id: userId,
        current_amount: newCurrent,
        target_amount: existing.targetAmount,
        last_updated: date,
      })
      .select()
      .single();

    if (error || !data) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to record emergency fund withdrawal',
      });
    }

    // 2. Insert into savings ledger
    await client.from('savings_ledger_raw').insert([
      {
        user_id: userId,
        is_emergency_fund: true,
        amount: dto.amount,
        type: 'WITHDRAWAL',
        date,
        notes: dto.notes || 'Emergency fund withdrawal',
      },
    ]);

    // 3. Add back to available balance
    await this.balanceService.updateBalance(userId, dto.amount, date, token);

    return this.mapFund(data);
  }

  private mapFund(raw: any) {
    const target = Number(raw.target_amount || 0);
    const current = Number(raw.current_amount || 0);
    const percentage = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;

    return {
      currentAmount: current,
      targetAmount: target,
      remainingAmount: Math.max(0, target - current),
      percentage,
      isFullyFunded: current >= target && target > 0,
      lastUpdated: raw.last_updated || null,
    };
  }
}
