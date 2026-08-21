import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { LoansService } from '../loans/loans.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { startOfMonth, parseISO } from 'date-fns';

@Injectable()
export class AssetsService {
  private readonly logger = new Logger(AssetsService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
    private readonly loansService: LoansService,
  ) {}

  async listAssets(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('assets_raw')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      this.logger.error(`Error listing assets for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch assets',
      });
    }

    return (data || []).map((a) => this.mapAsset(a));
  }

  async getAsset(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('assets_raw')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Asset not found',
      });
    }

    if (data.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this asset',
      });
    }

    return this.mapAsset(data);
  }

  async calculateNetWorth(userId: string, token?: string) {
    const assets = await this.listAssets(userId, token);
    const loanSummary = await this.loansService.getLoanSummary(userId, token);

    const now = new Date();
    const startOfThisMonth = startOfMonth(now);

    // 1. Current Net Worth
    const activeAssets = assets.filter((a) => !a.sellPrice);
    const currentTotalAssets = activeAssets.reduce((sum, a) => sum + a.value, 0);
    const currentTotalLiabilities = loanSummary.totalOwed;
    const currentNetWorth = currentTotalAssets - currentTotalLiabilities;

    // 2. Start of Month Net Worth
    const startOfMonthAssets = assets.filter((a) => {
      const createdAt = a.createdAt ? parseISO(a.createdAt) : null;
      const soldDate = a.soldDate ? parseISO(a.soldDate) : null;
      return (
        createdAt &&
        createdAt < startOfThisMonth &&
        (!soldDate || soldDate >= startOfThisMonth)
      );
    });
    const startOfMonthTotalAssets = startOfMonthAssets.reduce((sum, a) => sum + a.value, 0);
    const startOfMonthNetWorth = startOfMonthTotalAssets - currentTotalLiabilities;

    const change = currentNetWorth - startOfMonthNetWorth;

    return {
      totalAssets: Number(currentTotalAssets.toFixed(2)),
      totalLiabilities: Number(currentTotalLiabilities.toFixed(2)),
      netWorth: Number(currentNetWorth.toFixed(2)),
      monthlyChange: Number(change.toFixed(2)),
      assetCount: activeAssets.length,
    };
  }

  async createAsset(userId: string, dto: CreateAssetDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('assets_raw')
      .insert([
        {
          user_id: userId,
          name: dto.name,
          type: dto.type,
          value: dto.value,
        },
      ])
      .select()
      .single();

    if (error || !data) {
      this.logger.error(`Error creating asset: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create asset',
      });
    }

    // If marked as new purchase, deduct purchase price from liquid available balance
    if (dto.source === 'new') {
      await this.balanceService.updateBalance(userId, -dto.value, new Date(), token);
    }

    return this.mapAsset(data);
  }

  async updateAsset(userId: string, id: string, dto: UpdateAssetDto, token?: string) {
    const existing = await this.getAsset(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.type !== undefined) updates.type = dto.type;
    if (dto.value !== undefined) updates.value = dto.value;
    if (dto.sellPrice !== undefined) updates.sell_price = dto.sellPrice;
    if (dto.soldDate !== undefined) updates.sold_date = dto.soldDate;

    const { data: updated, error } = await client
      .from('assets_raw')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update asset',
      });
    }

    // If asset was sold in this update, credit the sale amount to available balance
    if (dto.sellPrice && !existing.sellPrice) {
      await this.balanceService.updateBalance(
        userId,
        dto.sellPrice,
        dto.soldDate || new Date().toISOString(),
        token,
      );
    }

    return this.mapAsset(updated);
  }

  async deleteAsset(userId: string, id: string, token?: string) {
    await this.getAsset(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const { error } = await client
      .from('assets_raw')
      .delete()
      .eq('id', id);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete asset',
      });
    }

    return { message: 'Asset deleted successfully' };
  }

  private mapAsset(raw: any) {
    return {
      id: raw.id,
      userId: raw.user_id,
      name: raw.name,
      type: raw.type,
      value: Number(raw.value),
      sellPrice: raw.sell_price ? Number(raw.sell_price) : null,
      soldDate: raw.sold_date || null,
      createdAt: raw.created_at,
    };
  }
}
