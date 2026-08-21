import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseService.name);
  private client: SupabaseClient;
  private adminClient: SupabaseClient;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const supabaseUrl = this.configService.get<string>('supabase.url');
    const anonKey = this.configService.get<string>('supabase.anonKey');
    const serviceRoleKey = this.configService.get<string>('supabase.serviceRoleKey') || anonKey || '';

    if (!supabaseUrl || !anonKey) {
      this.logger.error('Missing Supabase configuration');
      throw new Error('Supabase URL and Anon Key must be configured');
    }

    this.client = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    this.adminClient = createClient(supabaseUrl, serviceRoleKey || anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    this.logger.log('Supabase clients initialized successfully');
  }

  getClient(token?: string): SupabaseClient {
    if (token) {
      return this.getClientForUser(token);
    }
    return this.adminClient || this.client;
  }

  getAdminClient(): SupabaseClient {
    return this.adminClient;
  }

  getClientForUser(token: string): SupabaseClient {
    const supabaseUrl = this.configService.get<string>('supabase.url') || '';
    const anonKey = this.configService.get<string>('supabase.anonKey') || '';
    return createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
  }
}
