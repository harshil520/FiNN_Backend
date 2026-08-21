import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { LoginDto, ResendOtpDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ErrorCode } from '../../common/constants/error-codes';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async sendOtp(dto: LoginDto) {
    const { error } = await this.supabaseService.getClient().auth.signInWithOtp({
      email: dto.email,
      options: {
        shouldCreateUser: true,
      },
    });

    if (error) {
      this.logger.error(`Error sending OTP to ${dto.email}: ${error.message}`);
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: error.message,
      });
    }

    return {
      message: 'Verification code sent successfully to ' + dto.email,
      email: dto.email,
    };
  }

  async resendOtp(dto: ResendOtpDto) {
    const { error } = await this.supabaseService.getClient().auth.signInWithOtp({
      email: dto.email,
      options: {
        shouldCreateUser: false,
      },
    });

    if (error) {
      this.logger.error(`Error resending OTP to ${dto.email}: ${error.message}`);
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: error.message,
      });
    }

    return {
      message: 'New verification code sent to ' + dto.email,
      email: dto.email,
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const { data, error } = await this.supabaseService.getClient().auth.verifyOtp({
      email: dto.email,
      token: dto.token,
      type: 'email',
    });

    if (error || !data.session || !data.user) {
      this.logger.warn(`OTP verification failed for ${dto.email}: ${error?.message}`);
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: error?.message || 'Invalid or expired verification code',
      });
    }

    // Activate user profile in profiles table
    try {
      const { error: profileError } = await this.supabaseService
        .getAdminClient()
        .from('profiles')
        .update({ is_activated: true, updated_at: new Date().toISOString() })
        .eq('id', data.user.id);

      if (profileError) {
        this.logger.warn(`Could not update profile activation for ${data.user.id}: ${profileError.message}`);
      }
    } catch (profileErr: any) {
      this.logger.warn(`Profile activation hook error: ${profileErr.message}`);
    }

    return {
      user: {
        id: data.user.id,
        email: data.user.email,
        role: data.user.role,
        createdAt: data.user.created_at,
      },
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresIn: data.session.expires_in,
        tokenType: data.session.token_type,
      },
    };
  }

  async refreshToken(dto: RefreshTokenDto) {
    const { data, error } = await this.supabaseService
      .getClient()
      .auth.refreshSession({ refresh_token: dto.refreshToken });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: error?.message || 'Invalid refresh token',
      });
    }

    return {
      user: {
        id: data.user.id,
        email: data.user.email,
        role: data.user.role,
      },
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresIn: data.session.expires_in,
        tokenType: data.session.token_type,
      },
    };
  }

  async logout(token: string) {
    // Attempt sign out using client
    try {
      const { error } = await this.supabaseService.getClient().auth.admin.signOut(token);
      if (error && error.message !== 'Auth session missing!') {
        this.logger.warn(`Logout error: ${error.message}`);
      }
    } catch (err: any) {
      this.logger.warn(`Logout error: ${err.message}`);
    }

    return { message: 'Successfully signed out' };
  }

  async getMe(userId: string) {
    const { data: profile, error } = await this.supabaseService
      .getAdminClient()
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      this.logger.error(`Failed to fetch profile for user ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not load user profile',
      });
    }

    return {
      userId,
      profile: profile
        ? {
            id: profile.id,
            username: profile.username,
            displayName: profile.display_name,
            firstName: profile.first_name,
            lastName: profile.last_name,
            avatarUrl: profile.avatar_url,
            isActivated: profile.is_activated,
            updatedAt: profile.updated_at,
          }
        : null,
    };
  }
}
