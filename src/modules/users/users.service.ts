import {
  Injectable,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { BalanceService } from '../balance/balance.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async getProfile(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) {
      this.logger.error(`Profile not found for ${userId}: ${error?.message}`);
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Profile not found',
      });
    }

    return this.mapProfile(data, await this.safeBalance(userId, token));
  }

  async updateProfile(userId: string, dto: UpdateProfileDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    // If username is being changed, check uniqueness
    if (dto.username) {
      const { data: existing } = await client
        .from('profiles')
        .select('id')
        .ilike('username', dto.username)
        .neq('id', userId)
        .maybeSingle();

      if (existing) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Username is already taken',
        });
      }
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (dto.username !== undefined) updates.username = dto.username;
    if (dto.displayName !== undefined) updates.display_name = dto.displayName;
    if (dto.firstName !== undefined) updates.first_name = dto.firstName;
    if (dto.lastName !== undefined) updates.last_name = dto.lastName;
    if (dto.avatarUrl !== undefined) updates.avatar_url = dto.avatarUrl;

    const { data, error } = await client
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();

    if (error || !data) {
      this.logger.error(`Failed to update profile for ${userId}: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not update profile',
      });
    }

    return this.mapProfile(data, await this.safeBalance(userId, token));
  }

  async searchProfiles(query: string, currentUserId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .ilike('username', `%${query}%`)
      .neq('id', currentUserId)
      .limit(10);

    if (error) {
      this.logger.error(`Search profiles error: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to search users',
      });
    }

    return (data || []).map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.display_name,
      avatarUrl: p.avatar_url,
    }));
  }

  private async safeBalance(userId: string, token?: string) {
    try {
      return await this.balanceService.getBalance(userId, token);
    } catch {
      return { availableBalance: 0, totalSavingAmount: 0 };
    }
  }

  private mapProfile(raw: any, balance?: { availableBalance: number; totalSavingAmount: number }) {
    return {
      id: raw.id,
      username: raw.username,
      displayName: raw.display_name,
      firstName: raw.first_name,
      lastName: raw.last_name,
      avatarUrl: raw.avatar_url,
      isActivated: raw.is_activated,
      updatedAt: raw.updated_at,
      availableBalance: balance?.availableBalance ?? 0,
      totalSavingAmount: balance?.totalSavingAmount ?? 0,
    };
  }
}
