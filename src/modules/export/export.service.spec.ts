import { Test, TestingModule } from '@nestjs/testing';
import { ExportService } from './export.service';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';

describe('ExportService', () => {
  let service: ExportService;
  let supabaseService: Partial<SupabaseService>;

  const mockAdminClient = {
    from: jest.fn(),
  };

  beforeEach(async () => {
    supabaseService = {
      getAdminClient: jest.fn().mockReturnValue(mockAdminClient as any),
      getClient: jest.fn().mockReturnValue(mockAdminClient as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportService,
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<ExportService>(ExportService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('exportTransactionsCsv', () => {
    it('should generate CSV formatted string', async () => {
      mockAdminClient.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                {
                  date: '2026-08-21T00:00:00Z',
                  type: 'expense',
                  category: { name: 'Food' },
                  amount: 15,
                  payment_mode: 'UPI',
                  status: 'PAID',
                  notes: 'Snack',
                },
              ],
              error: null,
            }),
          }),
        }),
      });

      const csv = await service.exportTransactionsCsv('user-1');
      expect(csv).toContain('Date,Type,Category,Amount,PaymentMode,Status,Notes');
      expect(csv).toContain('"2026-08-21","expense","Food","15","UPI","PAID","Snack"');
    });
  });
});
