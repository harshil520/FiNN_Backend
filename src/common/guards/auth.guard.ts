import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { ErrorCode } from '../constants/error-codes';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private readonly supabaseService: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: ErrorCode.AUTH_REQUIRED,
        message: 'Authentication token is required',
      });
    }

    const token = authHeader.substring(7);

    try {
      const { data, error } = await this.supabaseService.getClient().auth.getUser(token);

      if (error || !data?.user) {
        throw new UnauthorizedException({
          code: ErrorCode.INVALID_CREDENTIALS,
          message: error?.message || 'Invalid or expired session token',
        });
      }

      request.user = {
        id: data.user.id,
        email: data.user.email,
        role: data.user.role,
        app_metadata: data.user.app_metadata,
        user_metadata: data.user.user_metadata,
        token: token,
      };

      return true;
    } catch (err: any) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException({
        code: ErrorCode.AUTH_REQUIRED,
        message: 'Authentication failed: ' + (err.message || 'Unknown error'),
      });
    }
  }
}
