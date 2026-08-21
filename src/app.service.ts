import { Injectable } from '@nestjs/common';
import { SupabaseService } from './infrastructure/supabase/supabase.service';

@Injectable()
export class AppService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getHealth() {
    let databaseStatus = 'healthy';
    try {
      const { error } = await this.supabaseService
        .getClient()
        .from('categories')
        .select('id')
        .limit(1);
      if (error) {
        databaseStatus = 'degraded: ' + error.message;
      }
    } catch {
      databaseStatus = 'unreachable';
    }

    return {
      status: 'ok',
      service: 'finn-backend',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      database: databaseStatus,
      uptime: process.uptime(),
    };
  }
}
